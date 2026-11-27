import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { AuthPrincipal } from '../common/auth-principal';
import type { UpdateMeDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(user: AuthPrincipal) {
    const profile = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        name: true,
        avatarUrl: true,
        baseCurrency: true,
        timezone: true,
        monthStartDay: true,
        createdAt: true,
      },
    });
    if (!profile) throw new NotFoundException('Account not found.');
    return profile;
  }

  async updateMe(user: AuthPrincipal, input: UpdateMeDto) {
    if (input.timezone) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: input.timezone });
      } catch {
        throw new BadRequestException(
          'timezone must be a valid IANA timezone.',
        );
      }
    }

    return this.prisma.user.update({
      where: { id: user.userId },
      data: {
        ...(input.name !== undefined
          ? { name: input.name.trim() || null }
          : {}),
        ...(input.baseCurrency !== undefined
          ? { baseCurrency: input.baseCurrency }
          : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.monthStartDay !== undefined
          ? { monthStartDay: input.monthStartDay }
          : {}),
      },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        name: true,
        avatarUrl: true,
        baseCurrency: true,
        timezone: true,
        monthStartDay: true,
        createdAt: true,
      },
    });
  }

  async deleteMe(user: AuthPrincipal) {
    await this.prisma.$transaction(async (tx) => {
      await tx.auditLog.updateMany({
        where: { userId: user.userId },
        data: { userId: null },
      });
      const deleted = await tx.user.deleteMany({ where: { id: user.userId } });
      if (deleted.count !== 1)
        throw new NotFoundException('Account not found.');
      await tx.auditLog.create({ data: { action: 'user.deleted' } });
    });
    return { message: 'Account and associated data deleted.' };
  }
}
