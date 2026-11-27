import { BudgetPeriod } from '../generated/prisma/client';
import { budgetPeriodRange } from './budget-period';

describe('budgetPeriodRange', () => {
  it('uses the original day for monthly periods across short months', () => {
    const range = budgetPeriodRange(
      BudgetPeriod.MONTHLY,
      new Date('2025-01-31T00:00:00.000Z'),
      new Date('2025-02-15T12:00:00.000Z'),
    );

    expect(range.start.toISOString()).toBe('2025-01-31T00:00:00.000Z');
    expect(range.end.toISOString()).toBe('2025-02-28T00:00:00.000Z');
  });

  it('does not move a future weekly budget period before its configured start', () => {
    const range = budgetPeriodRange(
      BudgetPeriod.WEEKLY,
      new Date('2025-03-15T00:00:00.000Z'),
      new Date('2025-03-01T12:00:00.000Z'),
    );

    expect(range.start.toISOString()).toBe('2025-03-15T00:00:00.000Z');
    expect(range.end.toISOString()).toBe('2025-03-22T00:00:00.000Z');
  });
});
