import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthPrincipal } from '../common/auth-principal';
import { PrismaService } from '../database/prisma.service';
import type {
  CreateMerchantRuleDto,
  SuggestCategoryDto,
  UpdateMerchantRuleDto,
} from './rules.dto';

@Injectable()
export class RulesService {
  constructor(private readonly prisma: PrismaService) {}

  list(user: AuthPrincipal) {
    return this.prisma.merchantRule.findMany({
      where: { userId: user.userId },
      include: { category: { select: { id: true, name: true, kind: true } } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async create(user: AuthPrincipal, input: CreateMerchantRuleDto) {
    await this.requireCategory(user, input.categoryId);
    return this.prisma.merchantRule.create({
      data: {
        userId: user.userId,
        pattern: input.pattern.trim(),
        categoryId: input.categoryId,
        priority: input.priority ?? 0,
      },
      include: { category: { select: { id: true, name: true, kind: true } } },
    });
  }

  async update(user: AuthPrincipal, id: string, input: UpdateMerchantRuleDto) {
    if (input.categoryId) await this.requireCategory(user, input.categoryId);
    const updated = await this.prisma.merchantRule.updateMany({
      where: { id, userId: user.userId },
      data: {
        ...(input.pattern !== undefined
          ? { pattern: input.pattern.trim() }
          : {}),
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
      },
    });
    if (updated.count !== 1)
      throw new NotFoundException('Merchant rule not found.');
    return this.prisma.merchantRule.findUniqueOrThrow({
      where: { id },
      include: { category: { select: { id: true, name: true, kind: true } } },
    });
  }

  async remove(user: AuthPrincipal, id: string) {
    const deleted = await this.prisma.merchantRule.deleteMany({
      where: { id, userId: user.userId },
    });
    if (deleted.count !== 1)
      throw new NotFoundException('Merchant rule not found.');
    return { message: 'Merchant rule deleted.' };
  }

  async suggest(user: AuthPrincipal, input: SuggestCategoryDto) {
    const merchant = input.merchant.trim().toLowerCase();
    const rules = await this.prisma.merchantRule.findMany({
      where: {
        userId: user.userId,
        category: { kind: input.kind },
      },
      include: { category: { select: { id: true, name: true, kind: true } } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    const match = rules
      .filter((rule) => merchant.includes(rule.pattern.trim().toLowerCase()))
      .sort(
        (left, right) =>
          right.priority - left.priority ||
          right.pattern.length - left.pattern.length,
      )[0];
    return { category: match?.category ?? null, ruleId: match?.id ?? null };
  }

  private async requireCategory(user: AuthPrincipal, categoryId: string) {
    const category = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        OR: [{ userId: null, isSystem: true }, { userId: user.userId }],
      },
      select: { id: true },
    });
    if (!category) throw new NotFoundException('Category not found.');
  }
}
