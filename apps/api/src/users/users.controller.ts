import { Body, Controller, Delete, Get, Patch } from '@nestjs/common';

import { CurrentUser } from '../common/current-user.decorator';
import type { AuthPrincipal } from '../common/auth-principal';
import { UpdateMeDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: AuthPrincipal) {
    return this.users.getMe(user);
  }

  @Patch()
  updateMe(@CurrentUser() user: AuthPrincipal, @Body() input: UpdateMeDto) {
    return this.users.updateMe(user, input);
  }

  @Delete()
  deleteMe(@CurrentUser() user: AuthPrincipal) {
    return this.users.deleteMe(user);
  }
}
