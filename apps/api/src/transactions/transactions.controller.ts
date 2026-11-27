import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import {
  BulkTransactionsDto,
  CheckDuplicatesDto,
  CreateTransactionDto,
  TransactionQueryDto,
  UpdateTransactionDto,
} from './transactions.dto';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthPrincipal,
    @Query() query: TransactionQueryDto,
  ) {
    return this.transactions.list(user, query);
  }

  @Post()
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateTransactionDto,
  ) {
    return this.transactions.create(user, input);
  }

  @Post('bulk')
  bulk(@CurrentUser() user: AuthPrincipal, @Body() input: BulkTransactionsDto) {
    return this.transactions.bulk(user, input.transactions);
  }

  @Post('check-duplicates')
  checkDuplicates(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CheckDuplicatesDto,
  ) {
    return this.transactions.checkDuplicates(user, input);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.transactions.get(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateTransactionDto,
  ) {
    return this.transactions.update(user, id, input);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.transactions.remove(user, id);
  }

  @Post(':id/restore')
  restore(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.transactions.restore(user, id);
  }
}
