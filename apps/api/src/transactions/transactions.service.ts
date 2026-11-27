import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { createHash, randomUUID } from 'node:crypto';

import type { AuthPrincipal } from '../common/auth-principal';
import { PrismaService } from '../database/prisma.service';
import type {
  CheckDuplicatesDto,
  CreateTransactionDto,
  DuplicateCandidateDto,
  TransferDto,
  TransactionQueryDto,
  UpdateTransactionDto,
} from './transactions.dto';

const transactionInclude = {
  account: { select: { id: true, name: true, type: true, currency: true } },
  category: {
    select: { id: true, name: true, kind: true, icon: true, color: true },
  },
} as const;

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthPrincipal, query: TransactionQueryDto) {
    if (query.from && query.to && new Date(query.from) > new Date(query.to)) {
      throw new BadRequestException(
        'from must be earlier than or equal to to.',
      );
    }
    if (query.min && query.max && new Prisma.Decimal(query.min).gt(query.max)) {
      throw new BadRequestException('min must be less than or equal to max.');
    }
    const where: Prisma.TransactionWhereInput = {
      userId: user.userId,
      deletedAt: null,
      ...(query.from || query.to
        ? {
            occurredAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.accountId ? { accountId: query.accountId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.min || query.max
        ? {
            amount: {
              ...(query.min ? { gte: new Prisma.Decimal(query.min) } : {}),
              ...(query.max ? { lte: new Prisma.Decimal(query.max) } : {}),
            },
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { description: { contains: query.q, mode: 'insensitive' } },
              { merchant: { contains: query.q, mode: 'insensitive' } },
              { notes: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const transactions = await this.prisma.transaction.findMany({
      where,
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      include: transactionInclude,
    });
    const hasMore = transactions.length > query.limit;
    if (hasMore) transactions.pop();
    return {
      items: transactions,
      nextCursor: hasMore
        ? (transactions[transactions.length - 1]?.id ?? null)
        : null,
    };
  }

  async get(user: AuthPrincipal, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId: user.userId, deletedAt: null },
      include: transactionInclude,
    });
    if (!transaction) throw new NotFoundException('Transaction not found.');
    return transaction;
  }

  async create(user: AuthPrincipal, input: CreateTransactionDto) {
    const prior = await this.prisma.transaction.findUnique({
      where: {
        userId_clientId: { userId: user.userId, clientId: input.clientId },
      },
      include: transactionInclude,
    });
    if (prior) return prior;

    const account = await this.requireAccount(user, input.accountId);
    await this.requireCategory(user, input.categoryId, input.type);
    const source = input.source ?? 'MANUAL';
    const fingerprint =
      source === 'MANUAL'
        ? null
        : transactionFingerprint({
            accountId: account.id,
            amount: input.amount,
            type: input.type,
            occurredAt: input.occurredAt,
            merchant: input.merchant,
          });

    try {
      return await this.prisma.transaction.create({
        data: {
          userId: user.userId,
          accountId: account.id,
          categoryId: input.categoryId,
          clientId: input.clientId,
          type: input.type,
          amount: new Prisma.Decimal(input.amount),
          occurredAt: new Date(input.occurredAt),
          description: input.description?.trim() || null,
          merchant: input.merchant?.trim() || null,
          paymentMode: input.paymentMode,
          balanceAfter: input.balanceAfter
            ? new Prisma.Decimal(input.balanceAfter)
            : null,
          notes: input.notes?.trim() || null,
          source,
          providerRef: input.providerRef?.trim() || null,
          fingerprint,
        },
        include: transactionInclude,
      });
    } catch (error) {
      if (!isUniqueConstraint(error)) throw error;
      const duplicate = await this.findDuplicate(
        user.userId,
        input,
        account.id,
        fingerprint,
      );
      if (duplicate) return duplicate;
      throw new ConflictException(
        'This transaction conflicts with an existing transaction.',
      );
    }
  }

  async bulk(user: AuthPrincipal, transactions: CreateTransactionDto[]) {
    const results = [];
    for (const transaction of transactions) {
      results.push(await this.create(user, transaction));
    }
    return { items: results };
  }

  async checkDuplicates(user: AuthPrincipal, input: CheckDuplicatesDto) {
    const accountIds = [
      ...new Set(input.transactions.map((item) => item.accountId)),
    ];
    const accounts = await this.prisma.account.findMany({
      where: { id: { in: accountIds }, userId: user.userId, deletedAt: null },
      select: { id: true },
    });
    const owned = new Set(accounts.map((account) => account.id));
    if (accountIds.some((id) => !owned.has(id))) {
      throw new NotFoundException('One or more accounts were not found.');
    }
    const duplicates = await Promise.all(
      input.transactions.map(async (candidate) => {
        const fingerprint = transactionFingerprint(candidate);
        const existing = await this.findDuplicate(
          user.userId,
          candidate,
          candidate.accountId,
          fingerprint,
        );
        return {
          clientId: candidate.clientId,
          duplicate: Boolean(existing),
          transactionId: existing?.id ?? null,
        };
      }),
    );
    return { items: duplicates };
  }

  async update(user: AuthPrincipal, id: string, input: UpdateTransactionDto) {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, userId: user.userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Transaction not found.');
    if (existing.isTransfer) {
      throw new BadRequestException(
        'Transfer entries must be changed through the transfer operation.',
      );
    }

    const accountId = input.accountId ?? existing.accountId;
    const type = input.type ?? existing.type;
    await this.requireAccount(user, accountId);
    await this.requireCategory(
      user,
      input.categoryId === undefined
        ? (existing.categoryId ?? undefined)
        : (input.categoryId ?? undefined),
      type,
    );
    const amount = input.amount ?? existing.amount.toString();
    const occurredAt = input.occurredAt ?? existing.occurredAt.toISOString();
    const merchant =
      input.merchant === undefined ? existing.merchant : input.merchant;
    const fingerprint =
      existing.source === 'MANUAL'
        ? null
        : transactionFingerprint({
            accountId,
            amount,
            type,
            occurredAt,
            merchant: merchant ?? undefined,
          });

    try {
      await this.prisma.transaction.updateMany({
        where: { id, userId: user.userId, deletedAt: null },
        data: {
          ...(input.accountId !== undefined
            ? { accountId: input.accountId }
            : {}),
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.amount !== undefined
            ? { amount: new Prisma.Decimal(input.amount) }
            : {}),
          ...(input.occurredAt !== undefined
            ? { occurredAt: new Date(input.occurredAt) }
            : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
          ...(input.merchant !== undefined
            ? { merchant: input.merchant?.trim() || null }
            : {}),
          ...(input.paymentMode !== undefined
            ? { paymentMode: input.paymentMode }
            : {}),
          ...(input.balanceAfter !== undefined
            ? {
                balanceAfter: input.balanceAfter
                  ? new Prisma.Decimal(input.balanceAfter)
                  : null,
              }
            : {}),
          ...(input.notes !== undefined
            ? { notes: input.notes?.trim() || null }
            : {}),
          fingerprint,
        },
      });
    } catch (error) {
      if (isUniqueConstraint(error)) {
        throw new ConflictException(
          'This transaction conflicts with an existing transaction.',
        );
      }
      throw error;
    }
    return this.get(user, id);
  }

  async remove(user: AuthPrincipal, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId: user.userId, deletedAt: null },
      select: { id: true, isTransfer: true, transferGroupId: true },
    });
    if (!transaction) throw new NotFoundException('Transaction not found.');
    await this.prisma.transaction.updateMany({
      where:
        transaction.isTransfer && transaction.transferGroupId
          ? {
              userId: user.userId,
              transferGroupId: transaction.transferGroupId,
              deletedAt: null,
            }
          : { id: transaction.id, userId: user.userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return { message: 'Transaction deleted.' };
  }

  async restore(user: AuthPrincipal, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId: user.userId, deletedAt: { not: null } },
      select: { id: true, isTransfer: true, transferGroupId: true },
    });
    if (!transaction) throw new NotFoundException('Transaction not found.');

    await this.prisma.transaction.updateMany({
      where:
        transaction.isTransfer && transaction.transferGroupId
          ? {
              userId: user.userId,
              transferGroupId: transaction.transferGroupId,
              deletedAt: { not: null },
            }
          : {
              id: transaction.id,
              userId: user.userId,
              deletedAt: { not: null },
            },
      data: { deletedAt: null },
    });
    return this.get(user, id);
  }

  async transfer(user: AuthPrincipal, input: TransferDto) {
    if (input.fromAccountId === input.toAccountId) {
      throw new BadRequestException(
        'A transfer must use two different accounts.',
      );
    }
    const prior = await this.prisma.transaction.findFirst({
      where: {
        userId: user.userId,
        clientId: { in: [`${input.clientId}:out`, `${input.clientId}:in`] },
      },
    });
    if (prior) {
      if (!prior.transferGroupId) {
        throw new ConflictException('The saved transfer is incomplete.');
      }
      const pair = await this.prisma.transaction.findMany({
        where: { userId: user.userId, transferGroupId: prior.transferGroupId },
        include: transactionInclude,
        orderBy: { type: 'asc' },
      });
      if (pair.length !== 2)
        throw new ConflictException('The saved transfer is incomplete.');
      return { items: pair };
    }

    const [from, to] = await Promise.all([
      this.requireAccount(user, input.fromAccountId),
      this.requireAccount(user, input.toAccountId),
    ]);
    if (from.currency !== to.currency) {
      throw new BadRequestException(
        'Transfer accounts must use the same currency.',
      );
    }
    const groupId = randomUUID();
    const occurredAt = new Date(input.occurredAt);
    const amount = new Prisma.Decimal(input.amount);
    const created = await this.prisma.$transaction(async (tx) => {
      const outgoing = await tx.transaction.create({
        data: {
          userId: user.userId,
          accountId: from.id,
          clientId: `${input.clientId}:out`,
          type: 'DEBIT',
          amount,
          occurredAt,
          description: input.description?.trim() || 'Transfer',
          isTransfer: true,
          transferGroupId: groupId,
        },
        include: transactionInclude,
      });
      const incoming = await tx.transaction.create({
        data: {
          userId: user.userId,
          accountId: to.id,
          clientId: `${input.clientId}:in`,
          type: 'CREDIT',
          amount,
          occurredAt,
          description: input.description?.trim() || 'Transfer',
          isTransfer: true,
          transferGroupId: groupId,
        },
        include: transactionInclude,
      });
      return [outgoing, incoming];
    });
    return { items: created };
  }

  private requireAccount(user: AuthPrincipal, accountId: string) {
    return this.prisma.account
      .findFirst({
        where: {
          id: accountId,
          userId: user.userId,
          deletedAt: null,
          isArchived: false,
        },
      })
      .then((account) => {
        if (!account) throw new NotFoundException('Account not found.');
        return account;
      });
  }

  private async requireCategory(
    user: AuthPrincipal,
    categoryId: string | null | undefined,
    type: string,
  ) {
    if (!categoryId) return;
    const category = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        OR: [{ userId: null, isSystem: true }, { userId: user.userId }],
      },
      select: { kind: true },
    });
    if (!category) throw new NotFoundException('Category not found.');
    const requiredKind = type === 'DEBIT' ? 'EXPENSE' : 'INCOME';
    if (category.kind !== requiredKind) {
      throw new BadRequestException(
        `A ${requiredKind.toLowerCase()} category is required.`,
      );
    }
  }

  private async findDuplicate(
    userId: string,
    input: Pick<DuplicateCandidateDto, 'clientId' | 'providerRef'>,
    accountId: string,
    fingerprint: string | null,
  ) {
    const byClient = await this.prisma.transaction.findUnique({
      where: { userId_clientId: { userId, clientId: input.clientId } },
      include: transactionInclude,
    });
    if (byClient) return byClient;
    if (input.providerRef) {
      const byRef = await this.prisma.transaction.findFirst({
        where: {
          userId,
          accountId,
          providerRef: input.providerRef.trim(),
          deletedAt: null,
        },
        include: transactionInclude,
      });
      if (byRef) return byRef;
    }
    if (fingerprint) {
      return this.prisma.transaction.findFirst({
        where: { userId, fingerprint, deletedAt: null },
        include: transactionInclude,
      });
    }
    return null;
  }
}

function transactionFingerprint(input: {
  accountId: string;
  amount: string;
  type: string;
  occurredAt: string;
  merchant?: string;
}) {
  const date = new Date(input.occurredAt);
  date.setUTCSeconds(0, 0);
  const normalizedAmount = new Prisma.Decimal(input.amount).toFixed(2);
  const parts = [
    input.accountId,
    date.toISOString(),
    normalizedAmount,
    input.type,
    input.merchant?.trim().toLowerCase() ?? '',
  ];
  return createHash('sha256').update(parts.join('|')).digest('hex');
}

function isUniqueConstraint(error: unknown): error is { code: 'P2002' } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}
