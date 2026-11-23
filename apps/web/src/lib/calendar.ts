/**
 * Calendar dates (YYYY-MM-DD) in El Salvador's time zone. Pure helpers: every calendar date in
 * the app (scheduled, done, purchased, expiration) is a local Salvadoran date without a time.
 */

export const APP_TIME_ZONE = 'America/El_Salvador';

const MS_PER_DAY = 86_400_000;

/** en-CA formats as YYYY-MM-DD. */
const isoFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's date in El Salvador (YYYY-MM-DD), whatever the device's time zone. */
export function todayIso(now: Date = new Date()): string {
  return isoFormatter.format(now);
}

export interface CalendarDate {
  year: number;
  /** 1–12 */
  month: number;
  day: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(iso: string): CalendarDate | null {
  const match = ISO_DATE.exec(iso);
  if (!match) return null;
  const [, y, m, d] = match;
  const date = { year: Number(y), month: Number(m), day: Number(d) };
  if (date.month < 1 || date.month > 12 || date.day < 1) return null;
  if (date.day > daysInMonth(date.year, date.month)) return null;
  return date;
}

export function toIsoDate({ year, month, day }: CalendarDate): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;
}

function toUtcMs(iso: string): number {
  const d = parseIsoDate(iso);
  if (!d) throw new RangeError(`Invalid ISO date: ${iso}`);
  return Date.UTC(d.year, d.month - 1, d.day);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(toUtcMs(iso) + days * MS_PER_DAY);
  return toIsoDate({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}
