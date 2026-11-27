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
import { AccountsService } from './accounts.service';
import { CreateAccountDto, UpdateAccountDto } from './accounts.dto';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  list(@CurrentUser() user: AuthPrincipal) {
    return this.accounts.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthPrincipal, @Body() input: CreateAccountDto) {
    return this.accounts.create(user, input);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.accounts.get(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateAccountDto,
  ) {
    return this.accounts.update(user, id, input);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.accounts.remove(user, id);
  }
}
