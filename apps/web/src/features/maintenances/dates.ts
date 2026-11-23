import type { IsoDate, Maintenance } from '@/domain';
import { daysBetween, daysInMonth, parseIsoDate, toIsoDate } from '@/lib/calendar';

/**
 * A scheduled maintenance within this many days (today included) is "due soon" (amber).
 * Change it here to adjust every list, badge and fleet alert.
 */
export const MAINTENANCE_DUE_SOON_DAYS = 15;

/**
 * Adds calendar months. When the day does not exist in the target month it uses that month's
 * last day: 31 Jan + 1 → 28 Feb (29 in leap years); 31 Mar + 1 → 30 Apr; 30 Nov + 3 → 28/29 Feb.
 */
export function addMonths(iso: IsoDate, months: number): IsoDate {
  const date = parseIsoDate(iso);
  if (!date || !Number.isInteger(months)) throw new RangeError(`Invalid input: ${iso} + ${months}`);
  const zeroBased = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(zeroBased / 12);
  const month = (zeroBased % 12) + 1;
  return toIsoDate({ year, month, day: Math.min(date.day, daysInMonth(year, month)) });
}

/**
 * Display state of a maintenance:
 * - overdue: scheduled before today (red, "Vencido")
 * - due_soon: scheduled from today up to MAINTENANCE_DUE_SOON_DAYS days ahead (amber, "Próximo")
 * - upcoming: scheduled later (accent blue, "Próximo")
 * - completed ("Hecho") / cancelled ("Cancelado")
 */
export type MaintenanceState = 'overdue' | 'due_soon' | 'upcoming' | 'completed' | 'cancelled';

export function getMaintenanceState(
  maintenance: Pick<Maintenance, 'status' | 'scheduledOn'>,
  today: IsoDate,
  dueSoonDays: number = MAINTENANCE_DUE_SOON_DAYS,
): MaintenanceState {
  if (maintenance.status === 'completed') return 'completed';
  if (maintenance.status === 'cancelled') return 'cancelled';
  const days = daysBetween(today, maintenance.scheduledOn);
  if (days < 0) return 'overdue';
  if (days <= dueSoonDays) return 'due_soon';
  return 'upcoming';
}

/** Date for the next occurrence when a recurring maintenance is done; null if it does not repeat. */
export function nextOccurrenceDate(
  maintenance: Pick<Maintenance, 'recurrence'>,
  completedOn: IsoDate,
): IsoDate | null {
  const rule = maintenance.recurrence;
  if (!rule) return null;
  switch (rule.unit) {
    case 'months':
      return addMonths(completedOn, rule.every);
  }
}
