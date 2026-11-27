import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import { ReportRangeDto } from './dashboard.dto';
import { DashboardService } from './dashboard.service';

@Controller()
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('dashboard/summary')
  summary(@CurrentUser() user: AuthPrincipal) {
    return this.dashboard.summary(user);
  }

  @Get('reports/monthly')
  monthly(@CurrentUser() user: AuthPrincipal, @Query() query: ReportRangeDto) {
    return this.dashboard.monthly(user, query);
  }

  @Get('reports/category-wise')
  categoryWise(
    @CurrentUser() user: AuthPrincipal,
    @Query() query: ReportRangeDto,
  ) {
    return this.dashboard.categoryWise(user, query);
  }

  @Get('reports/trend')
  trend(@CurrentUser() user: AuthPrincipal, @Query() query: ReportRangeDto) {
    return this.dashboard.trend(user, query);
  }

  @Get('reports/merchants')
  merchants(
    @CurrentUser() user: AuthPrincipal,
    @Query() query: ReportRangeDto,
  ) {
    return this.dashboard.merchants(user, query);
  }

  @Get('reports/export')
  async export(
    @CurrentUser() user: AuthPrincipal,
    @Query() query: ReportRangeDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="transactions.csv"',
    );
    return this.dashboard.exportCsv(user, query);
  }
}
