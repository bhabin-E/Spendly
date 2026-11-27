import { Injectable } from '@nestjs/common';
import type { AuthPrincipal } from '../common/auth-principal';
import { PrismaService } from '../database/prisma.service';
import type {
  CreateSmsEventsDto,
  SmsEventQueryDto,
} from '../categories/rules.dto';

@Injectable()
export class SmsEventsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthPrincipal, input: CreateSmsEventsDto) {
    const result = await this.prisma.smsEvent.createMany({
      data: input.events.map((event) => ({
        userId: user.userId,
        smsHash: event.smsHash.toLowerCase(),
        status: event.status,
      })),
      skipDuplicates: true,
    });
    return { created: result.count };
  }

  list(user: AuthPrincipal, query: SmsEventQueryDto) {
    return this.prisma.smsEvent.findMany({
      where: {
        userId: user.userId,
        ...(query.since ? { createdAt: { gte: new Date(query.since) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { id: true, smsHash: true, status: true, createdAt: true },
    });
  }
}
