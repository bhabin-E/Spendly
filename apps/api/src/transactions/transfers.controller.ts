import { Body, Controller, Post } from '@nestjs/common';

import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import { TransferDto } from './transactions.dto';
import { TransactionsService } from './transactions.service';

@Controller('transfers')
export class TransfersController {
  constructor(private readonly transactions: TransactionsService) {}

  @Post()
  create(@CurrentUser() user: AuthPrincipal, @Body() input: TransferDto) {
    return this.transactions.transfer(user, input);
  }
}
