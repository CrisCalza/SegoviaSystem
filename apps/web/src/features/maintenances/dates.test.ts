import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isLeapYear, parseIsoDate, todayIso } from '@/lib/calendar';
import { formatDate } from '@/lib/format';
import {
  addMonths,
  getMaintenanceState,
  MAINTENANCE_DUE_SOON_DAYS,
  nextOccurrenceDate,
} from './dates';

describe('addMonths', () => {
  it('adds calendar months keeping the day', () => {
    expect(addMonths('2026-01-15', 3)).toBe('2026-04-15');
    expect(addMonths('2026-05-01', 1)).toBe('2026-06-01');
  });

  it('uses the last day of the month when the day does not exist', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29'); // leap year
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30');
    expect(addMonths('2026-08-31', 3)).toBe('2026-11-30');
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  });

  it('crosses year boundaries in both directions', () => {
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-31');
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
    expect(addMonths('2026-02-10', -3)).toBe('2025-11-10');
    expect(addMonths('2026-05-31', -3)).toBe('2026-02-28');
    expect(addMonths('2026-01-15', 24)).toBe('2028-01-15');
  });

  it('rejects invalid input', () => {
    expect(() => addMonths('2026-02-30', 1)).toThrow(RangeError);
    expect(() => addMonths('31/01/2026', 1)).toThrow(RangeError);
    expect(() => addMonths('2026-01-31', 1.5)).toThrow(RangeError);
  });
});

describe('calendar helpers', () => {
  it('knows leap years', () => {
    expect([2024, 2028, 2000].map(isLeapYear)).toEqual([true, true, true]);
    expect([2026, 2100, 1900].map(isLeapYear)).toEqual([false, false, false]);
  });

  it('validates dates', () => {
    expect(parseIsoDate('2028-02-29')).not.toBeNull();
    expect(parseIsoDate('2026-02-29')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
  });

  it('counts days across months and years', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-11-23', '2026-11-08')).toBe(-15);
    expect(addDays('2026-12-25', 10)).toBe('2027-01-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it("uses El Salvador's date (UTC−6), not the device's", () => {
    // 02:00 UTC on 1 Jan is still 31 Dec in El Salvador.
    expect(todayIso(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31');
    expect(todayIso(new Date('2027-01-01T06:00:00Z'))).toBe('2027-01-01');
  });

  it('formats dates as dd/mm/aaaa', () => {
    expect(formatDate('2026-02-05')).toBe('05/02/2026');
  });
});

describe('getMaintenanceState', () => {
  const today = '2026-11-23';
  const scheduled = (scheduledOn: string) => ({ status: 'scheduled' as const, scheduledOn });

  it('is overdue before today', () => {
    expect(getMaintenanceState(scheduled('2026-11-22'), today)).toBe('overdue');
    expect(getMaintenanceState(scheduled('2025-12-31'), today)).toBe('overdue');
  });

  it('is due soon from today through the configured window', () => {
    expect(MAINTENANCE_DUE_SOON_DAYS).toBe(15);
    expect(getMaintenanceState(scheduled('2026-11-23'), today)).toBe('due_soon');
    expect(getMaintenanceState(scheduled('2026-12-08'), today)).toBe('due_soon'); // +15
    expect(getMaintenanceState(scheduled('2026-12-09'), today)).toBe('upcoming'); // +16
  });

  it('respects a custom window and year changes', () => {
    // 28/12/2026 → 05/01/2027 is 8 days.
    expect(getMaintenanceState(scheduled('2027-01-05'), '2026-12-28', 8)).toBe('due_soon');
    expect(getMaintenanceState(scheduled('2027-01-05'), '2026-12-28', 7)).toBe('upcoming');
  });

  it('done and cancelled ignore the date', () => {
    expect(getMaintenanceState({ status: 'completed', scheduledOn: '2020-01-01' }, today)).toBe(
      'completed',
    );
    expect(getMaintenanceState({ status: 'cancelled', scheduledOn: '2020-01-01' }, today)).toBe(
      'cancelled',
    );
  });
});

describe('nextOccurrenceDate', () => {
  it('adds the recurrence months to the completion date', () => {
    expect(nextOccurrenceDate({ recurrence: { unit: 'months', every: 3 } }, '2026-11-30')).toBe(
      '2027-02-28',
    );
    expect(nextOccurrenceDate({ recurrence: { unit: 'months', every: 1 } }, '2028-01-31')).toBe(
      '2028-02-29',
    );
  });

  it('returns null when it does not repeat', () => {
    expect(nextOccurrenceDate({ recurrence: null }, '2026-11-30')).toBeNull();
  });
});
