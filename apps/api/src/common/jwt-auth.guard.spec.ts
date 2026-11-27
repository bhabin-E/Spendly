import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { Reflector } from '@nestjs/core';

import type { PrismaService } from '../database/prisma.service';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  function setup(payload: unknown, session: unknown) {
    type SessionLookup = {
      where: {
        id: string;
        userId: string;
        revokedAt: null;
        expiresAt: { gt: Date };
        user: { status: 'ACTIVE' };
      };
      select: unknown;
    };
    const lookups: SessionLookup[] = [];
    const request = {
      path: '/v1/me',
      headers: { authorization: 'Bearer valid-token' },
    };
    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({ getRequest: () => request }),
    };
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
    const jwt = { verifyAsync: jest.fn().mockResolvedValue(payload) };
    const prisma = {
      session: {
        findFirst: jest.fn((args: SessionLookup) => {
          lookups.push(args);
          return session;
        }),
      },
    };
    const config = {
      get: jest.fn().mockReturnValue('test'),
      getOrThrow: jest.fn((key: string) => key),
    };
    const guard = new JwtAuthGuard(
      reflector as unknown as Reflector,
      jwt as unknown as JwtService,
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    );
    return { guard, context, request, prisma, lookups };
  }

  it('scopes the active session lookup to the verified subject', async () => {
    const { guard, context, request, lookups } = setup(
      { sub: 'user-id', sid: 'session-id' },
      {
        id: 'session-id',
        user: { id: 'user-id', email: 'user@example.com', role: 'USER' },
      },
    );

    await expect(
      guard.canActivate(context as unknown as ExecutionContext),
    ).resolves.toBe(true);

    expect(lookups[0]?.where.id).toBe('session-id');
    expect(lookups[0]?.where.userId).toBe('user-id');
    expect(lookups[0]?.where.revokedAt).toBeNull();
    expect(request).toHaveProperty('user.userId', 'user-id');
  });

  it('rejects malformed signed payloads before querying the database', async () => {
    const { guard, context, prisma } = setup(null, null);

    await expect(
      guard.canActivate(context as unknown as ExecutionContext),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.findFirst).not.toHaveBeenCalled();
  });
});
