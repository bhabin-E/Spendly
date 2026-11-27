import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import { CreateSmsEventsDto, SmsEventQueryDto } from '../categories/rules.dto';
import { SmsEventsService } from './sms-events.service';

@Controller('sms-events')
export class SmsEventsController {
  constructor(private readonly events: SmsEventsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateSmsEventsDto,
  ) {
    return this.events.create(user, input);
  }

  @Get()
  list(@CurrentUser() user: AuthPrincipal, @Query() query: SmsEventQueryDto) {
    return this.events.list(user, query);
  }
}
