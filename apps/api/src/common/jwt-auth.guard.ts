import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { PrismaService } from '../database/prisma.service';
import type { AuthPrincipal } from './auth-principal';
import { IS_PUBLIC_KEY } from './public.decorator';

interface AccessPayload {
  sub: string;
  sid: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthPrincipal }>();
    if (
      this.config.get('NODE_ENV') !== 'production' &&
      request.path.startsWith('/docs')
    ) {
      return true;
    }

    const authorization = request.headers.authorization;
    const match = authorization?.match(/^Bearer ([^\s]+)$/i);
    if (!match)
      throw new UnauthorizedException('A valid access token is required.');

    let payload: unknown;
    try {
      payload = await this.jwt.verifyAsync<Record<string, unknown>>(match[1], {
        algorithms: ['HS256'],
        issuer: this.config.getOrThrow<string>('JWT_ISSUER'),
        audience: this.config.getOrThrow<string>('JWT_AUDIENCE'),
      });
    } catch {
      throw new UnauthorizedException('A valid access token is required.');
    }

    if (!isAccessPayload(payload)) {
      throw new UnauthorizedException('A valid access token is required.');
    }

    const session = await this.prisma.session.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: 'ACTIVE' },
      },
      select: {
        id: true,
        user: { select: { id: true, email: true, role: true } },
      },
    });
    if (!session)
      throw new UnauthorizedException('A valid access token is required.');

    request.user = {
      userId: session.user.id,
      email: session.user.email,
      role: session.user.role,
      sessionId: session.id,
    };
    return true;
  }
}

function isAccessPayload(payload: unknown): payload is AccessPayload {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'sub' in payload &&
    'sid' in payload &&
    typeof payload.sub === 'string' &&
    payload.sub.length > 0 &&
    typeof payload.sid === 'string' &&
    payload.sid.length > 0
  );
}
