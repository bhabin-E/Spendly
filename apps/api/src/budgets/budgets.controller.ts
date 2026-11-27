import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';

import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import { BudgetsService } from './budgets.service';
import { CreateBudgetDto, UpdateBudgetDto } from './budgets.dto';

@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  list(@CurrentUser() user: AuthPrincipal) {
    return this.budgets.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthPrincipal, @Body() input: CreateBudgetDto) {
    return this.budgets.create(user, input);
  }

  @Get('progress')
  progress(@CurrentUser() user: AuthPrincipal) {
    return this.budgets.progress(user);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateBudgetDto,
  ) {
    return this.budgets.update(user, id, input);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.budgets.remove(user, id);
  }
}
