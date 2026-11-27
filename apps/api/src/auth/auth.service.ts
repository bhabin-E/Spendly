import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { AuthPrincipal } from '../common/auth-principal';
import { PrismaService } from '../database/prisma.service';
import { EmailService } from './email.service';
import type {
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

interface RequestMetadata {
  ip?: string;
  userAgent?: string;
  deviceName?: string;
}

interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  role: AuthPrincipal['role'];
  status: 'ACTIVE' | 'DISABLED';
  passwordHash: string | null;
}

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly email: EmailService,
  ) {}

  async register(input: RegisterDto) {
    const email = normalizeEmail(input.email);
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return {
        message:
          'If this address can be registered, check your email for next steps.',
      };
    }

    let user: Pick<AuthUser, 'id' | 'email' | 'name' | 'emailVerified'>;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            name: input.name?.trim() || null,
            passwordHash,
            identities: {
              create: { provider: 'LOCAL', providerUserId: email },
            },
            tokens: { create: { type: 'EMAIL_VERIFY', tokenHash, expiresAt } },
          },
          select: { id: true, email: true, name: true, emailVerified: true },
        });
        await tx.auditLog.create({
          data: { userId: created.id, action: 'auth.registered' },
        });
        return created;
      });
    } catch (error) {
      if (isUniqueConstraint(error)) {
        return {
          message:
            'If this address can be registered, check your email for next steps.',
        };
      }
      throw error;
    }

    const delivered = await this.email.sendOneTimeToken(
      user.email,
      token,
      'Verify your Pocketwise email',
    );
    return {
      message: 'Check your email to verify your account.',
      ...(this.isDevelopment() && !delivered
        ? { developmentVerificationToken: token }
        : {}),
    };
  }

  async verifyEmail(input: OneTimeTokenDto) {
    const token = await this.findValidOneTimeToken(input.token, 'EMAIL_VERIFY');
    if (!token) throw new BadTokenException();

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.oneTimeToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) throw new BadTokenException();
      await tx.user.update({
        where: { id: token.userId },
        data: { emailVerified: true },
      });
      await tx.oneTimeToken.updateMany({
        where: { userId: token.userId, type: 'EMAIL_VERIFY', usedAt: null },
        data: { usedAt: now },
      });
      await tx.auditLog.create({
        data: { userId: token.userId, action: 'auth.email_verified' },
      });
    });
    return { message: 'Email verified.' };
  }

  async resendVerification(input: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(input.email) },
      select: { id: true, email: true, emailVerified: true },
    });
    if (!user || user.emailVerified) {
      return { message: 'If verification is needed, an email will be sent.' };
    }

    const token = await this.createOneTimeToken(user.id, 'EMAIL_VERIFY', 24);
    const delivered = await this.email.sendOneTimeToken(
      user.email,
      token,
      'Verify your Pocketwise email',
    );
    return {
      message: 'If verification is needed, an email will be sent.',
      ...(this.isDevelopment() && !delivered
        ? { developmentVerificationToken: token }
        : {}),
    };
  }

  async login(input: LoginDto, metadata: RequestMetadata) {
    const email = normalizeEmail(input.email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      await argon2.hash(input.password, { type: argon2.argon2id });
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches =
      user.passwordHash !== null &&
      (await argon2.verify(user.passwordHash, input.password));
    if (!passwordMatches) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.user.update({
          where: { id: user.id },
          data: { failedLogins: { increment: 1 } },
          select: { failedLogins: true },
        });
        if (updated.failedLogins >= 5) {
          await tx.user.update({
            where: { id: user.id },
            data: { lockedUntil: new Date(Date.now() + 15 * 60 * 1000) },
          });
        }
        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: 'auth.login_failed',
            ip: metadata.ip,
          },
        });
      });
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (!user.emailVerified) {
      throw new ForbiddenException('Verify your email before signing in.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null },
    });
    return this.createSession(user, metadata, 'auth.login');
  }

  async googleSignIn(input: GoogleSignInDto, metadata: RequestMetadata) {
    const audiences = this.config
      .getOrThrow<string>('GOOGLE_CLIENT_IDS')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (audiences.length === 0) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured.',
      );
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: input.idToken,
        audience: audiences,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('The Google identity token is invalid.');
    }
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      throw new UnauthorizedException('A verified Google email is required.');
    }

    const email = normalizeEmail(payload.email);
    let user: AuthUser;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const existingIdentity = await tx.authIdentity.findUnique({
          where: {
            provider_providerUserId: {
              provider: 'GOOGLE',
              providerUserId: payload.sub,
            },
          },
          include: { user: true },
        });
        if (existingIdentity) return existingIdentity.user;

        const existingUser = await tx.user.findUnique({ where: { email } });
        const linkedUser = existingUser
          ? await tx.user.update({
              where: { id: existingUser.id },
              data: {
                emailVerified: true,
                name: existingUser.name ?? payload.name ?? null,
                avatarUrl: existingUser.avatarUrl ?? payload.picture ?? null,
              },
            })
          : await tx.user.create({
              data: {
                email,
                emailVerified: true,
                name: payload.name ?? null,
                avatarUrl: payload.picture ?? null,
              },
            });
        await tx.authIdentity.create({
          data: {
            userId: linkedUser.id,
            provider: 'GOOGLE',
            providerUserId: payload.sub,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: linkedUser.id,
            action: 'auth.google_login',
            ip: metadata.ip,
          },
        });
        return linkedUser;
      });
    } catch (error) {
      if (isUniqueConstraint(error)) {
        const identity = await this.prisma.authIdentity.findUnique({
          where: {
            provider_providerUserId: {
              provider: 'GOOGLE',
              providerUserId: payload.sub,
            },
          },
          include: { user: true },
        });
        if (identity) user = identity.user;
        else throw error;
      } else {
        throw error;
      }
    }

    if (user.status !== 'ACTIVE')
      throw new UnauthorizedException('Invalid sign-in.');
    return this.createSession(user, metadata, 'auth.google_login');
  }

  async refresh(input: RefreshDto) {
    const tokenHash = hashToken(input.refreshToken);
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const token = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { session: { include: { user: true } } },
      });
      if (!token) return null;

      if (token.usedAt) {
        await tx.session.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.refreshToken.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.auditLog.create({
          data: {
            userId: token.session.userId,
            action: 'auth.refresh_reuse_detected',
          },
        });
        return null;
      }

      if (
        token.revokedAt ||
        token.expiresAt <= now ||
        token.session.revokedAt ||
        token.session.expiresAt <= now ||
        token.session.user.status !== 'ACTIVE'
      ) {
        return null;
      }

      const claimed = await tx.refreshToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        await tx.session.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return null;
      }

      const refreshToken = randomBytes(32).toString('base64url');
      const expiresAt = this.refreshExpiry(now);
      await tx.refreshToken.create({
        data: {
          sessionId: token.sessionId,
          familyId: token.familyId,
          tokenHash: hashToken(refreshToken),
          expiresAt,
        },
      });
      await tx.session.update({
        where: { id: token.sessionId },
        data: { lastUsedAt: now, expiresAt },
      });
      return {
        user: token.session.user,
        sessionId: token.sessionId,
        refreshToken,
      };
    });

    if (!result)
      throw new UnauthorizedException(
        'The refresh token is invalid or expired.',
      );
    return {
      accessToken: await this.signAccessToken(result.user, result.sessionId),
      refreshToken: result.refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.getOrThrow<number>('JWT_ACCESS_TTL_SECONDS'),
    };
  }

  async logout(user: AuthPrincipal) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { id: user.sessionId, userId: user.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { sessionId: user.sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.auditLog.create({
        data: { userId: user.userId, action: 'auth.logout' },
      }),
    ]);
    return { message: 'Signed out.' };
  }

  async logoutAll(user: AuthPrincipal) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { userId: user.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { session: { userId: user.userId }, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.auditLog.create({
        data: { userId: user.userId, action: 'auth.logout_all' },
      }),
    ]);
    return { message: 'All sessions signed out.' };
  }

  async listSessions(user: AuthPrincipal) {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId: user.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastUsedAt: 'desc' },
      select: {
        id: true,
        deviceName: true,
        userAgent: true,
        ip: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return sessions.map((session) => ({
      ...session,
      isCurrent: session.id === user.sessionId,
    }));
  }

  async revokeSession(user: AuthPrincipal, sessionId: string) {
    const now = new Date();
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId: user.userId, revokedAt: null },
      select: { id: true },
    });
    if (!session) throw new NotFoundException('Session not found.');

    await this.prisma.$transaction([
      this.prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { sessionId: session.id, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.auditLog.create({
        data: { userId: user.userId, action: 'auth.session_revoked' },
      }),
    ]);
    return { message: 'Session revoked.' };
  }

  async forgotPassword(input: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(input.email) },
      select: { id: true, email: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      return {
        message:
          'If the account exists, password reset instructions will be sent.',
      };
    }

    const token = await this.createOneTimeToken(user.id, 'PASSWORD_RESET', 1);
    const delivered = await this.email.sendOneTimeToken(
      user.email,
      token,
      'Reset your Pocketwise password',
    );
    return {
      message:
        'If the account exists, password reset instructions will be sent.',
      ...(this.isDevelopment() && !delivered
        ? { developmentResetToken: token }
        : {}),
    };
  }

  async resetPassword(input: ResetPasswordDto) {
    const token = await this.findValidOneTimeToken(
      input.token,
      'PASSWORD_RESET',
    );
    if (!token) throw new BadTokenException();
    const passwordHash = await argon2.hash(input.newPassword, {
      type: argon2.argon2id,
    });
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.oneTimeToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new BadTokenException();
      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash, failedLogins: 0, lockedUntil: null },
      });
      await tx.session.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { session: { userId: token.userId }, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.oneTimeToken.updateMany({
        where: { userId: token.userId, type: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: now },
      });
      await tx.auditLog.create({
        data: { userId: token.userId, action: 'auth.password_reset' },
      });
    });
    return { message: 'Password changed. Sign in again on your devices.' };
  }

  async changePassword(user: AuthPrincipal, input: ChangePasswordDto) {
    const record = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { passwordHash: true },
    });
    if (
      !record?.passwordHash ||
      !(await argon2.verify(record.passwordHash, input.currentPassword))
    ) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const passwordHash = await argon2.hash(input.newPassword, {
      type: argon2.argon2id,
    });
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.userId },
        data: { passwordHash },
      }),
      this.prisma.session.updateMany({
        where: {
          userId: user.userId,
          id: { not: user.sessionId },
          revokedAt: null,
        },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: {
          session: { userId: user.userId, id: { not: user.sessionId } },
          revokedAt: null,
        },
        data: { revokedAt: now },
      }),
      this.prisma.auditLog.create({
        data: { userId: user.userId, action: 'auth.password_changed' },
      }),
    ]);
    return { message: 'Password changed. Other sessions were signed out.' };
  }

  async setPassword(user: AuthPrincipal, input: SetPasswordDto) {
    const record = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { passwordHash: true },
    });
    if (!record) throw new NotFoundException('Account not found.');
    if (record.passwordHash)
      throw new ConflictException('This account already has a password.');

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.userId },
        data: { passwordHash },
      }),
      this.prisma.authIdentity.create({
        data: {
          userId: user.userId,
          provider: 'LOCAL',
          providerUserId: user.email,
        },
      }),
      this.prisma.auditLog.create({
        data: { userId: user.userId, action: 'auth.password_set' },
      }),
    ]);
    return { message: 'Password set.' };
  }

  private async createSession(
    user: AuthUser,
    metadata: RequestMetadata,
    auditAction: string,
  ) {
    if (user.status !== 'ACTIVE')
      throw new UnauthorizedException('Invalid sign-in.');
    const now = new Date();
    const familyId = randomUUID();
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = this.refreshExpiry(now);
    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.session.create({
        data: {
          userId: user.id,
          familyId,
          deviceName: metadata.deviceName ?? null,
          userAgent: metadata.userAgent?.slice(0, 512) ?? null,
          ip: metadata.ip ?? null,
          lastUsedAt: now,
          expiresAt,
          refreshTokens: {
            create: { familyId, tokenHash: hashToken(refreshToken), expiresAt },
          },
        },
      });
      await tx.auditLog.create({
        data: { userId: user.id, action: auditAction, ip: metadata.ip },
      });
      return created;
    });

    return {
      accessToken: await this.signAccessToken(user, session.id),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.getOrThrow<number>('JWT_ACCESS_TTL_SECONDS'),
      user: publicUser(user),
    };
  }

  private async signAccessToken(
    user: Pick<AuthUser, 'id' | 'role'>,
    sessionId: string,
  ) {
    return this.jwt.signAsync(
      { sub: user.id, sid: sessionId, role: user.role },
      { algorithm: 'HS256' },
    );
  }

  private refreshExpiry(from: Date) {
    const days = this.config.getOrThrow<number>('REFRESH_TOKEN_DAYS');
    return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private async createOneTimeToken(
    userId: string,
    type: 'EMAIL_VERIFY' | 'PASSWORD_RESET',
    hours: number,
  ) {
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.oneTimeToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: now },
      });
      await tx.oneTimeToken.create({
        data: {
          userId,
          type,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + hours * 60 * 60 * 1000),
        },
      });
    });
    return token;
  }

  private findValidOneTimeToken(
    token: string,
    type: 'EMAIL_VERIFY' | 'PASSWORD_RESET',
  ) {
    return this.prisma.oneTimeToken.findFirst({
      where: {
        tokenHash: hashToken(token),
        type,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true },
    });
  }

  private isDevelopment() {
    return this.config.get('NODE_ENV') === 'development';
  }
}

class BadTokenException extends UnauthorizedException {
  constructor() {
    super('The token is invalid or expired.');
  }
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function publicUser(
  user: Pick<AuthUser, 'id' | 'email' | 'name' | 'emailVerified'>,
) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerified: user.emailVerified,
  };
}

function isUniqueConstraint(error: unknown): error is { code: 'P2002' } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}
