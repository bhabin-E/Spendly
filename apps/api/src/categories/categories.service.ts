import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthPrincipal } from '../common/auth-principal';
import { PrismaService } from '../database/prisma.service';
import type { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list(user: AuthPrincipal) {
    return this.prisma.category.findMany({
      where: {
        OR: [{ userId: null, isSystem: true }, { userId: user.userId }],
      },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
  }

  async create(user: AuthPrincipal, input: CreateCategoryDto) {
    try {
      return await this.prisma.category.create({
        data: {
          userId: user.userId,
          name: input.name.trim(),
          kind: input.kind,
          icon: input.icon,
          color: input.color,
        },
      });
    } catch (error) {
      if (isUniqueConstraint(error)) {
        throw new ConflictException(
          'A category with this name and type already exists.',
        );
      }
      throw error;
    }
  }

  async update(user: AuthPrincipal, id: string, input: UpdateCategoryDto) {
    const updated = await this.prisma.category.updateMany({
      where: { id, userId: user.userId, isSystem: false },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
      },
    });
    if (updated.count !== 1) throw new NotFoundException('Category not found.');
    return this.prisma.category.findUniqueOrThrow({ where: { id } });
  }

  async remove(user: AuthPrincipal, id: string) {
    const deleted = await this.prisma.category.deleteMany({
      where: { id, userId: user.userId, isSystem: false },
    });
    if (deleted.count !== 1) throw new NotFoundException('Category not found.');
    return { message: 'Category deleted.' };
  }
}

function isUniqueConstraint(error: unknown): error is { code: 'P2002' } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}
