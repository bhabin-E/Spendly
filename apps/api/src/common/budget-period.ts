import type { BudgetPeriod } from '../generated/prisma/client';

export function budgetPeriodRange(
  period: BudgetPeriod,
  anchor: Date,
  now: Date,
) {
  const anchorStart = new Date(anchor);
  anchorStart.setUTCHours(0, 0, 0, 0);

  if (anchorStart > now) {
    return { start: anchorStart, end: nextPeriod(period, anchorStart) };
  }

  if (period === 'WEEKLY') {
    const elapsedWeeks = Math.floor(
      (now.getTime() - anchorStart.getTime()) / (7 * 24 * 60 * 60 * 1000),
    );
    const start = new Date(
      anchorStart.getTime() + elapsedWeeks * 7 * 24 * 60 * 60 * 1000,
    );
    return { start, end: new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000) };
  }

  if (period === 'YEARLY') {
    const month = anchorStart.getUTCMonth();
    const day = anchorStart.getUTCDate();
    let year = now.getUTCFullYear();
    let start = anchoredDate(year, month, day);
    if (start > now) start = anchoredDate(--year, month, day);
    return { start, end: anchoredDate(year + 1, month, day) };
  }

  const day = anchorStart.getUTCDate();
  let year = now.getUTCFullYear();
  let month = now.getUTCMonth();
  let start = anchoredDate(year, month, day);
  if (start > now) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
    start = anchoredDate(year, month, day);
  }
  month += 1;
  if (month > 11) {
    month = 0;
    year += 1;
  }
  return { start, end: anchoredDate(year, month, day) };
}

function nextPeriod(period: BudgetPeriod, date: Date) {
  if (period === 'WEEKLY') {
    return new Date(date.getTime() + 7 * 24 * 60 * 60 * 1000);
  }
  if (period === 'YEARLY') {
    return anchoredDate(
      date.getUTCFullYear() + 1,
      date.getUTCMonth(),
      date.getUTCDate(),
    );
  }
  return anchoredDate(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}

function anchoredDate(year: number, month: number, day: number) {
  const normalizedYear = year + Math.floor(month / 12);
  const normalizedMonth = ((month % 12) + 12) % 12;
  const lastDay = new Date(
    Date.UTC(normalizedYear, normalizedMonth + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(normalizedYear, normalizedMonth, Math.min(day, lastDay)),
  );
}
