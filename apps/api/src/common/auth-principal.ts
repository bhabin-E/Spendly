import type { Role } from '../generated/prisma/client';

export interface AuthPrincipal {
  userId: string;
  email: string;
  role: Role;
  sessionId: string;
}
