import { daysBetween, parseIsoDate, todayIso } from '@/lib/calendar';
import type { IsoDate } from './models';

export type DueState = 'ok' | 'upcoming' | 'overdue';

/** Days before a due date when an item is flagged as "Próximo" (circulation card notice). */
export const UPCOMING_WINDOW_DAYS = 15;

/** Whole days from `today` to `dueOn` (negative when past). NaN for malformed dates. */
export function daysUntil(dueOn: IsoDate, today: IsoDate = todayIso()): number {
  if (!parseIsoDate(dueOn) || !parseIsoDate(today)) return Number.NaN;
  return daysBetween(today, dueOn);
}

/** Classifies a due date relative to `today` (El Salvador): overdue, upcoming (≤ 15 days) or ok. */
export function getDueState(dueOn: IsoDate, today: IsoDate = todayIso()): DueState {
  const days = daysUntil(dueOn, today);
  if (Number.isNaN(days)) return 'ok';
  if (days < 0) return 'overdue';
  if (days <= UPCOMING_WINDOW_DAYS) return 'upcoming';
  return 'ok';
}
