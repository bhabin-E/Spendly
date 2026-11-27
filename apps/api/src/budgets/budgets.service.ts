import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

import type { AuthPrincipal } from '../common/auth-principal';
import { budgetPeriodRange } from '../common/budget-period';
import { PrismaService } from '../database/prisma.service';
import type { CreateBudgetDto, UpdateBudgetDto } from './budgets.dto';

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  list(user: AuthPrincipal) {
    return this.prisma.budget.findMany({
      where: { userId: user.userId },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
      orderBy: [{ period: 'asc' }, { startDate: 'desc' }],
    });
  }

  async create(user: AuthPrincipal, input: CreateBudgetDto) {
    await this.requireExpenseCategory(user, input.categoryId);
    const startDate = new Date(input.startDate);
    const duplicate = await this.prisma.budget.findFirst({
      where: {
        userId: user.userId,
        categoryId: input.categoryId ?? null,
        period: input.period,
        startDate,
      },
    });
    if (duplicate)
      throw new ConflictException(
        'A budget already exists for this period and category.',
      );

    return this.prisma.budget.create({
      data: {
        userId: user.userId,
        categoryId: input.categoryId,
        period: input.period,
        amount: new Prisma.Decimal(input.amount),
        startDate,
        alertAt: input.alertAt ?? [50, 80, 100],
      },
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async update(user: AuthPrincipal, id: string, input: UpdateBudgetDto) {
    const updated = await this.prisma.budget.updateMany({
      where: { id, userId: user.userId },
      data: {
        ...(input.amount !== undefined
          ? { amount: new Prisma.Decimal(input.amount) }
          : {}),
        ...(input.startDate !== undefined
          ? { startDate: new Date(input.startDate) }
          : {}),
        ...(input.alertAt !== undefined ? { alertAt: input.alertAt } : {}),
      },
    });
    if (updated.count !== 1) throw new NotFoundException('Budget not found.');
    return this.prisma.budget.findUniqueOrThrow({
      where: { id },
      include: { category: { select: { id: true, name: true } } },
    });
  }

  async remove(user: AuthPrincipal, id: string) {
    const deleted = await this.prisma.budget.deleteMany({
      where: { id, userId: user.userId },
    });
    if (deleted.count !== 1) throw new NotFoundException('Budget not found.');
    return { message: 'Budget deleted.' };
  }

  async progress(user: AuthPrincipal) {
    const budgets = await this.prisma.budget.findMany({
      where: { userId: user.userId },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
      orderBy: [{ period: 'asc' }, { startDate: 'desc' }],
    });

    return Promise.all(
      budgets.map(async (budget) => {
        const now = new Date();
        const range = budgetPeriodRange(budget.period, budget.startDate, now);
        const aggregate = await this.prisma.transaction.aggregate({
          where: {
            userId: user.userId,
            deletedAt: null,
            isTransfer: false,
            type: 'DEBIT',
            occurredAt: { gte: range.start, lt: range.end },
            ...(budget.categoryId ? { categoryId: budget.categoryId } : {}),
          },
          _sum: { amount: true },
        });
        const spent = aggregate._sum.amount ?? new Prisma.Decimal(0);
        const remaining = budget.amount.minus(spent);
        const percentage = spent
          .dividedBy(budget.amount)
          .mul(100)
          .toDecimalPlaces(2)
          .toNumber();
        return {
          ...budget,
          periodStart: range.start,
          periodEnd: range.end,
          spent: spent.toFixed(2),
          remaining: remaining.toFixed(2),
          percentage,
          exceeded: spent.greaterThan(budget.amount),
          triggeredAlerts: budget.alertAt.filter(
            (threshold) => percentage >= threshold,
          ),
        };
      }),
    );
  }

  private async requireExpenseCategory(
    user: AuthPrincipal,
    categoryId?: string,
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
    if (category.kind !== 'EXPENSE')
      throw new BadRequestException('Budgets require an expense category.');
  }
}
