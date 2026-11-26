import { describe, expect, it } from 'vitest';
import { svAddDays, svToday } from '../../../../supabase/tests/sv-date.mjs';

/**
 * The security check must send the same "today" as sv_today() (America/El_Salvador, UTC-6, no
 * daylight saving time). With the UTC date, a run after 18:00 in El Salvador sent tomorrow and
 * complete_maintenance answered completed_on_in_future.
 */
describe('svToday', () => {
  it.each([
    // [instant in UTC, date in El Salvador, the UTC date (what the old helper sent)]
    ['2026-11-25T23:00:00Z', '2026-11-25', '2026-11-25'], // 17:00 in El Salvador
    ['2026-11-26T00:30:00Z', '2026-11-25', '2026-11-26'], // 18:30: UTC is already tomorrow
    ['2026-11-26T05:00:00Z', '2026-11-25', '2026-11-26'], // 23:00
    ['2026-11-26T05:59:59Z', '2026-11-25', '2026-11-26'], // 23:59:59
    ['2026-11-26T06:00:00Z', '2026-11-26', '2026-11-26'], // midnight in El Salvador
    ['2027-01-01T03:00:00Z', '2026-12-31', '2027-01-01'], // New Year's Eve, 21:00
    ['2026-07-15T05:30:00Z', '2026-07-14', '2026-07-15'], // no daylight saving time in July
  ])('%s is %s in El Salvador', (instant, expected, utcDate) => {
    const now = new Date(instant);
    expect(svToday(now)).toBe(expected);
    expect(now.toISOString().slice(0, 10)).toBe(utcDate);
  });

  it('defaults to the current instant', () => {
    expect(svToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('svAddDays', () => {
  it('adds calendar days across months and years', () => {
    expect(svAddDays('2026-11-25', 90)).toBe('2027-02-23');
    expect(svAddDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(svAddDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
