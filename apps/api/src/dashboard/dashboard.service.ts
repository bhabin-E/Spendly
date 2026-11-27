import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

import type { AuthPrincipal } from '../common/auth-principal';
import { budgetPeriodRange } from '../common/budget-period';
import { PrismaService } from '../database/prisma.service';
import type { ReportRangeDto } from './dashboard.dto';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: AuthPrincipal) {
    const profile = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.userId },
      select: { monthStartDay: true, baseCurrency: true },
    });
    const now = new Date();
    const start = currentMonthStart(now, profile.monthStartDay);
    const transactionWhere = {
      userId: user.userId,
      deletedAt: null,
      isTransfer: false,
    } as const;
    const [
      monthlyTotals,
      accounts,
      balanceTotals,
      categoryTotals,
      recent,
      budgets,
    ] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: { ...transactionWhere, occurredAt: { gte: start, lte: now } },
        _sum: { amount: true },
      }),
      this.prisma.account.findMany({
        where: { userId: user.userId, deletedAt: null, isArchived: false },
        select: {
          id: true,
          name: true,
          currency: true,
          openingBalance: true,
          type: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.transaction.groupBy({
        by: ['accountId', 'type'],
        where: {
          userId: user.userId,
          deletedAt: null,
        },
        _sum: { amount: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          ...transactionWhere,
          type: 'DEBIT',
          categoryId: { not: null },
          occurredAt: { gte: start, lte: now },
        },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: 5,
      }),
      this.prisma.transaction.findMany({
        where: { userId: user.userId, deletedAt: null },
        take: 5,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        include: {
          account: { select: { id: true, name: true, currency: true } },
          category: {
            select: { id: true, name: true, icon: true, color: true },
          },
        },
      }),
      this.prisma.budget.findMany({
        where: { userId: user.userId },
        include: { category: { select: { id: true, name: true } } },
      }),
    ]);

    const byAccount = new Map<
      string,
      { credits: Prisma.Decimal; debits: Prisma.Decimal }
    >();
    for (const total of balanceTotals) {
      const current = byAccount.get(total.accountId) ?? {
        credits: new Prisma.Decimal(0),
        debits: new Prisma.Decimal(0),
      };
      const value = total._sum.amount ?? new Prisma.Decimal(0);
      if (total.type === 'CREDIT')
        current.credits = current.credits.plus(value);
      else current.debits = current.debits.plus(value);
      byAccount.set(total.accountId, current);
    }

    const accountResults = accounts.map((account) => {
      const total = byAccount.get(account.id);
      const balance = account.openingBalance
        .plus(total?.credits ?? 0)
        .minus(total?.debits ?? 0);
      return { ...account, balance: balance.toFixed(2) };
    });
    const balanceByCurrency = new Map<string, Prisma.Decimal>();
    for (const account of accountResults) {
      balanceByCurrency.set(
        account.currency,
        (balanceByCurrency.get(account.currency) ?? new Prisma.Decimal(0)).plus(
          account.balance,
        ),
      );
    }

    const income = totalForType(monthlyTotals, 'CREDIT');
    const expenses = totalForType(monthlyTotals, 'DEBIT');
    const savings = income.minus(expenses);
    const categoryIds = categoryTotals
      .map((item) => item.categoryId)
      .filter((id): id is string => id !== null);
    const categoryRows = categoryIds.length
      ? await this.prisma.category.findMany({
          where: { id: { in: categoryIds } },
          select: { id: true, name: true, icon: true, color: true },
        })
      : [];
    const categoryById = new Map(
      categoryRows.map((category) => [category.id, category]),
    );
    const topCategories = categoryTotals.map((item) => ({
      category: item.categoryId
        ? (categoryById.get(item.categoryId) ?? null)
        : null,
      amount: (item._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
    }));

    const budgetProgress = await Promise.all(
      budgets.map(async (budget) => {
        const period = budgetPeriodRange(budget.period, budget.startDate, now);
        const aggregate = await this.prisma.transaction.aggregate({
          where: {
            ...transactionWhere,
            type: 'DEBIT',
            occurredAt: { gte: period.start, lt: period.end },
            ...(budget.categoryId ? { categoryId: budget.categoryId } : {}),
          },
          _sum: { amount: true },
        });
        const spent = aggregate._sum.amount ?? new Prisma.Decimal(0);
        return {
          id: budget.id,
          category: budget.category,
          amount: budget.amount.toFixed(2),
          spent: spent.toFixed(2),
          percentage: spent
            .dividedBy(budget.amount)
            .mul(100)
            .toDecimalPlaces(2)
            .toNumber(),
        };
      }),
    );

    return {
      period: { from: start, to: now },
      baseCurrency: profile.baseCurrency,
      balances: [...balanceByCurrency].map(([currency, amount]) => ({
        currency,
        amount: amount.toFixed(2),
      })),
      income: income.toFixed(2),
      expenses: expenses.toFixed(2),
      savings: savings.toFixed(2),
      savingsRate: income.isZero()
        ? 0
        : savings.dividedBy(income).mul(100).toDecimalPlaces(2).toNumber(),
      accounts: accountResults,
      topCategories,
      budgets: budgetProgress,
      recentTransactions: recent,
    };
  }

  async monthly(user: AuthPrincipal, query: ReportRangeDto) {
    const range = parseRange(query);
    const months = monthRanges(range.from, range.to);
    const totals = await Promise.all(
      months.map(async ({ start, end }) => {
        const groups = await this.prisma.transaction.groupBy({
          by: ['type'],
          where: {
            userId: user.userId,
            deletedAt: null,
            isTransfer: false,
            occurredAt: { gte: start, lt: end },
          },
          _sum: { amount: true },
        });
        return {
          month: start.toISOString().slice(0, 7),
          income: totalForType(groups, 'CREDIT').toFixed(2),
          expenses: totalForType(groups, 'DEBIT').toFixed(2),
        };
      }),
    );
    return { items: totals };
  }

  async categoryWise(user: AuthPrincipal, query: ReportRangeDto) {
    const range = parseRange(query);
    const totals = await this.prisma.transaction.groupBy({
      by: ['categoryId', 'type'],
      where: {
        userId: user.userId,
        deletedAt: null,
        isTransfer: false,
        occurredAt: { gte: range.from, lte: range.to },
      },
      _sum: { amount: true },
    });
    const ids = [
      ...new Set(
        totals
          .map(({ categoryId }) => categoryId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const categories = await this.prisma.category.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, kind: true, icon: true, color: true },
    });
    const categoryById = new Map(
      categories.map((category) => [category.id, category]),
    );
    return {
      from: range.from,
      to: range.to,
      items: totals.map((item) => ({
        category: item.categoryId
          ? (categoryById.get(item.categoryId) ?? null)
          : null,
        type: item.type,
        amount: (item._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
      })),
    };
  }

  async trend(user: AuthPrincipal, query: ReportRangeDto) {
    return this.monthly(user, query);
  }

  async merchants(user: AuthPrincipal, query: ReportRangeDto) {
    const range = parseRange(query);
    const groups = await this.prisma.transaction.groupBy({
      by: ['merchant', 'type'],
      where: {
        userId: user.userId,
        deletedAt: null,
        isTransfer: false,
        merchant: { not: null },
        occurredAt: { gte: range.from, lte: range.to },
      },
      _sum: { amount: true },
      orderBy: { _sum: { amount: 'desc' } },
      take: 20,
    });
    return {
      from: range.from,
      to: range.to,
      items: groups.map((item) => ({
        merchant: item.merchant,
        type: item.type,
        amount: (item._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
      })),
    };
  }

  async exportCsv(user: AuthPrincipal, query: ReportRangeDto) {
    const range = parseRange(query);
    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId: user.userId,
        deletedAt: null,
        occurredAt: { gte: range.from, lte: range.to },
      },
      take: 10_000,
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      include: {
        account: { select: { name: true, currency: true } },
        category: { select: { name: true } },
      },
    });
    if (transactions.length === 10_000) {
      throw new BadRequestException(
        'Export range is too large; narrow the date range.',
      );
    }
    await this.prisma.auditLog.create({
      data: {
        userId: user.userId,
        action: 'data.exported',
        meta: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          rows: transactions.length,
        },
      },
    });
    const rows = [
      [
        'date',
        'type',
        'amount',
        'currency',
        'account',
        'category',
        'merchant',
        'description',
        'notes',
      ],
      ...transactions.map((transaction) => [
        transaction.occurredAt.toISOString(),
        transaction.type,
        transaction.amount.toFixed(2),
        transaction.account.currency,
        transaction.account.name,
        transaction.category?.name ?? '',
        transaction.merchant ?? '',
        transaction.description ?? '',
        transaction.notes ?? '',
      ]),
    ];
    return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  }
}

function currentMonthStart(now: Date, day: number) {
  const candidate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day),
  );
  if (now >= candidate) return candidate;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, day));
}

function totalForType(
  groups: Array<{ type: string; _sum: { amount: Prisma.Decimal | null } }>,
  type: string,
) {
  return (
    groups.find((group) => group.type === type)?._sum.amount ??
    new Prisma.Decimal(0)
  );
}

function parseRange(query: ReportRangeDto) {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from
    ? new Date(query.from)
    : new Date(to.getTime() - 365 * 24 * 60 * 60 * 1000);
  if (from > to)
    throw new BadRequestException('from must be earlier than or equal to to.');
  if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
    throw new BadRequestException('Report ranges cannot exceed 366 days.');
  }
  return { from, to };
}

function monthRanges(from: Date, to: Date) {
  const ranges = [];
  let start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  while (start <= to && ranges.length < 13) {
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
    );
    ranges.push({ start, end });
    start = end;
  }
  return ranges;
}

function csvCell(value: string) {
  const safeValue = /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}
