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
import {
  CreateMerchantRuleDto,
  SuggestCategoryDto,
  UpdateMerchantRuleDto,
} from './rules.dto';
import { RulesService } from './rules.service';

@Controller()
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get('rules')
  list(@CurrentUser() user: AuthPrincipal) {
    return this.rules.list(user);
  }

  @Post('rules')
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateMerchantRuleDto,
  ) {
    return this.rules.create(user, input);
  }

  @Patch('rules/:id')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateMerchantRuleDto,
  ) {
    return this.rules.update(user, id, input);
  }

  @Delete('rules/:id')
  remove(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.rules.remove(user, id);
  }

  @Post('categorize/suggest')
  suggest(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: SuggestCategoryDto,
  ) {
    return this.rules.suggest(user, input);
  }
}
