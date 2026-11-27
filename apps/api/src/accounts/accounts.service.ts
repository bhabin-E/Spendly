import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type { AuthPrincipal } from '../common/auth-principal';
import { PrismaService } from '../database/prisma.service';
import type { CreateAccountDto, UpdateAccountDto } from './accounts.dto';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthPrincipal) {
    const accounts = await this.prisma.account.findMany({
      where: { userId: user.userId, deletedAt: null },
      include: { bank: { select: { id: true, code: true, name: true } } },
      orderBy: [{ isArchived: 'asc' }, { name: 'asc' }],
    });
    const totals = await this.prisma.transaction.groupBy({
      by: ['accountId', 'type'],
      where: {
        userId: user.userId,
        deletedAt: null,
        accountId: { in: accounts.map((account) => account.id) },
      },
      _sum: { amount: true },
    });
    return accounts.map((account) => ({
      ...account,
      balance: balanceFor(account.openingBalance, totals, account.id).toFixed(
        2,
      ),
    }));
  }

  async get(user: AuthPrincipal, id: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, userId: user.userId, deletedAt: null },
      include: { bank: { select: { id: true, code: true, name: true } } },
    });
    if (!account) throw new NotFoundException('Account not found.');
    const totals = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: { accountId: id, userId: user.userId, deletedAt: null },
      _sum: { amount: true },
    });
    return {
      ...account,
      balance: balanceFor(account.openingBalance, totals, id).toFixed(2),
    };
  }

  async create(user: AuthPrincipal, input: CreateAccountDto) {
    if (input.smsScanningEnabled && input.type !== 'BANK') {
      throw new BadRequestException(
        'SMS scanning is only available for bank accounts.',
      );
    }
    if (input.bankId) {
      const bank = await this.prisma.bank.findFirst({
        where: { id: input.bankId, isActive: true },
        select: { id: true },
      });
      if (!bank) throw new NotFoundException('Bank not found.');
    }
    return this.prisma.account.create({
      data: {
        userId: user.userId,
        name: input.name.trim(),
        type: input.type,
        bankId: input.bankId,
        last4: input.last4,
        currency: input.currency ?? 'INR',
        openingBalance: new Prisma.Decimal(input.openingBalance ?? '0'),
        smsScanningEnabled: input.smsScanningEnabled ?? false,
        smsScanMode: input.smsScanMode ?? 'SINCE_LAST_SCAN',
        smsHistoryMinutes: input.smsHistoryMinutes ?? 60,
        ...(input.skipInitialSmsScan ? { smsLastScannedAt: new Date() } : {}),
      },
    });
  }

  async update(user: AuthPrincipal, id: string, input: UpdateAccountDto) {
    if (input.smsScanningEnabled) {
      const account = await this.prisma.account.findFirst({
        where: { id, userId: user.userId, deletedAt: null },
        select: { type: true },
      });
      if (!account) throw new NotFoundException('Account not found.');
      if (account.type !== 'BANK') {
        throw new BadRequestException(
          'SMS scanning is only available for bank accounts.',
        );
      }
    }
    const result = await this.prisma.account.updateMany({
      where: { id, userId: user.userId, deletedAt: null },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.last4 !== undefined ? { last4: input.last4 } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.openingBalance !== undefined
          ? { openingBalance: new Prisma.Decimal(input.openingBalance) }
          : {}),
        ...(input.isArchived !== undefined
          ? { isArchived: input.isArchived }
          : {}),
        ...(input.smsScanningEnabled !== undefined
          ? { smsScanningEnabled: input.smsScanningEnabled }
          : {}),
        ...(input.smsScanMode !== undefined
          ? { smsScanMode: input.smsScanMode }
          : {}),
        ...(input.smsHistoryMinutes !== undefined
          ? { smsHistoryMinutes: input.smsHistoryMinutes }
          : {}),
        ...(input.restartSmsScan ? { smsLastScannedAt: null } : {}),
        ...(input.smsLastScannedAt !== undefined
          ? { smsLastScannedAt: new Date(input.smsLastScannedAt) }
          : {}),
      },
    });
    if (result.count !== 1) throw new NotFoundException('Account not found.');
    return this.get(user, id);
  }

  async remove(user: AuthPrincipal, id: string) {
    const result = await this.prisma.account.updateMany({
      where: { id, userId: user.userId, deletedAt: null },
      data: { deletedAt: new Date(), isArchived: true },
    });
    if (result.count !== 1) throw new NotFoundException('Account not found.');
    return { message: 'Account deleted.' };
  }
}

function balanceFor(
  openingBalance: Prisma.Decimal,
  totals: Array<{
    accountId?: string;
    type: string;
    _sum: { amount: Prisma.Decimal | null };
  }>,
  accountId: string,
) {
  let balance = openingBalance;
  for (const total of totals) {
    if (total.accountId && total.accountId !== accountId) continue;
    const amount = total._sum.amount ?? new Prisma.Decimal(0);
    balance =
      total.type === 'CREDIT' ? balance.plus(amount) : balance.minus(amount);
  }
  return balance;
}
