import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../database/prisma.service';
import type { EmailService } from './email.service';
import { AuthService } from './auth.service';

describe('AuthService refresh-token rotation', () => {
  const activeToken = {
    id: 'refresh-id',
    sessionId: 'session-id',
    familyId: 'family-id',
    tokenHash: 'stored-hash',
    expiresAt: new Date(Date.now() + 60_000),
    usedAt: null,
    revokedAt: null,
    createdAt: new Date(),
    session: {
      id: 'session-id',
      userId: 'user-id',
      familyId: 'family-id',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-id',
        email: 'user@example.com',
        name: 'User',
        emailVerified: true,
        role: 'USER',
        status: 'ACTIVE',
        passwordHash: null,
      },
    },
  };

  function createService(token: Record<string, unknown> = activeToken) {
    type RefreshUpdate = {
      where: {
        id?: string;
        familyId?: string;
        usedAt?: null;
        revokedAt?: null;
        expiresAt?: { gt: Date };
      };
      data: { usedAt?: Date; revokedAt?: Date };
    };
    type SessionUpdate = {
      where: { familyId: string; revokedAt: null };
      data: { revokedAt: Date };
    };
    const refreshUpdates: RefreshUpdate[] = [];
    const sessionUpdates: SessionUpdate[] = [];
    const refreshCreates: Array<{
      data: {
        sessionId: string;
        familyId: string;
        tokenHash: string;
        expiresAt: Date;
      };
    }> = [];
    const tx = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue(token),
        updateMany: jest.fn((args: RefreshUpdate) => {
          refreshUpdates.push(args);
          return { count: 1 };
        }),
        create: jest.fn((args: (typeof refreshCreates)[number]) => {
          refreshCreates.push(args);
          return {};
        }),
      },
      session: {
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn((args: SessionUpdate) => {
          sessionUpdates.push(args);
          return { count: 1 };
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn((operation: (value: typeof tx) => unknown) =>
        operation(tx),
      ),
    };
    const jwt = { signAsync: jest.fn().mockResolvedValue('access-token') };
    const config = {
      getOrThrow: jest.fn((key: string) =>
        key === 'JWT_ACCESS_TTL_SECONDS' ? 900 : 30,
      ),
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
      config as unknown as ConfigService,
      {} as EmailService,
    );
    return { service, tx, jwt, refreshUpdates, sessionUpdates, refreshCreates };
  }

  it('marks the old token used and returns a new opaque refresh token', async () => {
    const { service, jwt, refreshUpdates, refreshCreates } = createService();

    const result = await service.refresh({
      refreshToken: 'old-refresh-token-value-1234567890',
    });

    expect(refreshUpdates).toHaveLength(1);
    expect(refreshUpdates[0]?.where).toMatchObject({
      id: 'refresh-id',
      usedAt: null,
      revokedAt: null,
    });
    expect(refreshUpdates[0]?.where.expiresAt?.gt).toBeInstanceOf(Date);
    expect(refreshUpdates[0]?.data.usedAt).toBeInstanceOf(Date);
    expect(refreshCreates).toHaveLength(1);
    expect(refreshCreates[0]?.data).toMatchObject({
      sessionId: 'session-id',
      familyId: 'family-id',
    });
    expect(refreshCreates[0]?.data.tokenHash).toHaveLength(64);
    expect(result).toMatchObject({
      accessToken: 'access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(result.refreshToken).toHaveLength(43);
    expect(jwt.signAsync).toHaveBeenCalled();
  });

  it('revokes the entire session family when a used refresh token is replayed', async () => {
    const { service, tx, refreshUpdates, sessionUpdates } = createService({
      ...activeToken,
      usedAt: new Date(),
    });

    await expect(
      service.refresh({
        refreshToken: 'replayed-refresh-token-value-123456789',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(sessionUpdates[0]?.where).toEqual({
      familyId: 'family-id',
      revokedAt: null,
    });
    expect(sessionUpdates[0]?.data.revokedAt).toBeInstanceOf(Date);
    expect(refreshUpdates[0]?.where).toEqual({
      familyId: 'family-id',
      revokedAt: null,
    });
    expect(refreshUpdates[0]?.data.revokedAt).toBeInstanceOf(Date);
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: { userId: 'user-id', action: 'auth.refresh_reuse_detected' },
    });
  });
});
