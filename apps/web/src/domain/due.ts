import type { IsoDate } from './models';

export type DueState = 'ok' | 'upcoming' | 'overdue';

/** Days before a due date when an item is flagged as "Próximo". */
export const UPCOMING_WINDOW_DAYS = 15;

const MS_PER_DAY = 86_400_000;

function toUtcDay(value: Date): number {
  return Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
}

/** Whole days from `today` to `dueOn` (negative when past). NaN for malformed dates. */
export function daysUntil(dueOn: IsoDate, today: Date = new Date()): number {
  const [y, m, d] = dueOn.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return Number.NaN;
  return (Date.UTC(y, m - 1, d) - toUtcDay(today)) / MS_PER_DAY;
}

/** Classifies a due date relative to `today`: overdue, upcoming (≤ 15 days) or ok. */
export function getDueState(dueOn: IsoDate, today: Date = new Date()): DueState {
  const days = daysUntil(dueOn, today);
  if (Number.isNaN(days)) return 'ok';
  if (days < 0) return 'overdue';
  if (days <= UPCOMING_WINDOW_DAYS) return 'upcoming';
  return 'ok';
}
