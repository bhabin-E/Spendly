import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';

@Controller()
export class BanksController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('banks')
  banks() {
    return this.prisma.bank.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, senderPatterns: true },
      orderBy: { name: 'asc' },
    });
  }

  @Get('parser-rules')
  async parserRules(
    @Query('sinceVersion', new ParseIntPipe({ optional: true }))
    sinceVersion = 0,
  ) {
    const rules = await this.prisma.parserTemplate.findMany({
      where: { isActive: true, version: { gt: sinceVersion } },
      include: { bank: { select: { code: true } } },
      orderBy: [{ version: 'asc' }, { createdAt: 'asc' }],
    });
    const latestVersion = await this.prisma.parserTemplate.aggregate({
      where: { isActive: true },
      _max: { version: true },
    });
    return {
      version: latestVersion._max.version ?? 0,
      rules: rules.map(({ bank, ...rule }) => ({
        ...rule,
        bankCode: bank?.code ?? null,
      })),
    };
  }
}
