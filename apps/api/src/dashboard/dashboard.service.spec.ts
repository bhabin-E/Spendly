import type { AuthPrincipal } from '../common/auth-principal';
import type { PrismaService } from '../database/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService CSV export', () => {
  it('escapes spreadsheet formula prefixes in exported values', async () => {
    const auditEntries: Array<{
      data: { userId: string; action: string; meta: unknown };
    }> = [];
    const prisma = {
      transaction: {
        findMany: jest.fn().mockResolvedValue([
          {
            occurredAt: new Date('2025-01-01T00:00:00.000Z'),
            type: 'DEBIT',
            amount: { toFixed: () => '10.00' },
            account: { currency: 'INR', name: 'Cash' },
            category: null,
            merchant: '=1+1',
            description: null,
            notes: null,
          },
        ]),
      },
      auditLog: {
        create: jest.fn((entry: (typeof auditEntries)[number]) => {
          auditEntries.push(entry);
          return {};
        }),
      },
    };
    const service = new DashboardService(prisma as unknown as PrismaService);
    const user = { userId: 'user-id' } as AuthPrincipal;

    const csv = await service.exportCsv(user, {});

    expect(csv).toContain('"\'=1+1"');
    expect(auditEntries[0]?.data.userId).toBe('user-id');
    expect(auditEntries[0]?.data.action).toBe('data.exported');
  });
});
