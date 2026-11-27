import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

import type { AuthPrincipal } from '../common/auth-principal';
import { CurrentUser } from '../common/current-user.decorator';
import { Public } from '../common/public.decorator';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  GoogleSignInDto,
  LoginDto,
  OneTimeTokenDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  SetPasswordDto,
} from './auth.dto';
import { AuthService } from './auth.service';

function metadata(request: Request, deviceName?: string) {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'],
    deviceName,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  register(@Body() input: RegisterDto) {
    return this.auth.register(input);
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('login')
  login(@Body() input: LoginDto, @Req() request: Request) {
    return this.auth.login(input, metadata(request, input.deviceName));
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('google')
  google(@Body() input: GoogleSignInDto, @Req() request: Request) {
    return this.auth.googleSignIn(input, metadata(request, input.deviceName));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('refresh')
  refresh(@Body() input: RefreshDto) {
    return this.auth.refresh(input);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('verify-email')
  verifyEmail(@Body() input: OneTimeTokenDto) {
    return this.auth.verifyEmail(input);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('resend-verification')
  resendVerification(@Body() input: ForgotPasswordDto) {
    return this.auth.resendVerification(input);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() input: ForgotPasswordDto) {
    return this.auth.forgotPassword(input);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reset-password')
  resetPassword(@Body() input: ResetPasswordDto) {
    return this.auth.resetPassword(input);
  }

  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: ChangePasswordDto,
  ) {
    return this.auth.changePassword(user, input);
  }

  @Post('set-password')
  setPassword(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: SetPasswordDto,
  ) {
    return this.auth.setPassword(user, input);
  }

  @Post('logout')
  logout(@CurrentUser() user: AuthPrincipal) {
    return this.auth.logout(user);
  }

  @Post('logout-all')
  logoutAll(@CurrentUser() user: AuthPrincipal) {
    return this.auth.logoutAll(user);
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthPrincipal) {
    return this.auth.listSessions(user);
  }

  @Delete('sessions/:id')
  revokeSession(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) sessionId: string,
  ) {
    return this.auth.revokeSession(user, sessionId);
  }
}
