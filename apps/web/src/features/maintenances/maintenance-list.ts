import type { Maintenance } from '@/domain';
import { getMaintenanceState } from './dates';

export interface MaintenanceListResult {
  /** Scheduled ones, soonest first (overdue at the top). */
  open: Maintenance[];
  /** Done and cancelled, most recent first. Empty unless history is shown. */
  history: Maintenance[];
  overdueCount: number;
}

/** Date that orders the history: when it was done, or when it was due (cancelled). */
const historyDate = (m: Maintenance) => m.completedOn ?? m.scheduledOn;

export function arrangeMaintenances(
  items: Maintenance[],
  today: string,
  showHistory: boolean,
): MaintenanceListResult {
  const open = items
    .filter((m) => m.status === 'scheduled')
    .sort(
      (a, b) => a.scheduledOn.localeCompare(b.scheduledOn) || a.title.localeCompare(b.title, 'es'),
    );
  const history = showHistory
    ? items
        .filter((m) => m.status !== 'scheduled')
        .sort((a, b) => historyDate(b).localeCompare(historyDate(a)))
    : [];
  const overdueCount = open.filter((m) => getMaintenanceState(m, today) === 'overdue').length;
  return { open, history, overdueCount };
}
