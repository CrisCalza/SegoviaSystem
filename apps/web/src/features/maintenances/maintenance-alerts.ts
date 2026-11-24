import type { Maintenance, Vehicle } from '@/domain';
import { getMaintenanceState } from './dates';

export interface DueCounts {
  /** Scheduled maintenances whose date has passed. */
  overdue: number;
  /** Scheduled within MAINTENANCE_DUE_SOON_DAYS (today included). */
  dueSoon: number;
}

const EMPTY: DueCounts = { overdue: 0, dueSoon: 0 };

/** Overdue and due-soon maintenance counts per fleet (fleet cards in /flotas). */
export function countDueByFleet(
  vehicles: Pick<Vehicle, 'id' | 'fleetId'>[],
  scheduled: Maintenance[],
  today: string,
): Map<string, DueCounts> {
  const fleetOf = new Map(vehicles.map((v) => [v.id, v.fleetId]));
  const counts = new Map<string, DueCounts>();
  for (const m of scheduled) {
    if (m.status !== 'scheduled') continue;
    const fleetId = fleetOf.get(m.vehicleId);
    if (!fleetId) continue;
    const state = getMaintenanceState(m, today);
    if (state !== 'overdue' && state !== 'due_soon') continue;
    const current = counts.get(fleetId) ?? { ...EMPTY };
    counts.set(fleetId, {
      overdue: current.overdue + (state === 'overdue' ? 1 : 0),
      dueSoon: current.dueSoon + (state === 'due_soon' ? 1 : 0),
    });
  }
  return counts;
}

export function dueCountsFor(counts: Map<string, DueCounts>, fleetId: string): DueCounts {
  return counts.get(fleetId) ?? EMPTY;
}

/** Earliest scheduled maintenance per vehicle ("Próximo mantenimiento" column). */
export function nextMaintenanceByVehicle(scheduled: Maintenance[]): Map<string, Maintenance> {
  const next = new Map<string, Maintenance>();
  for (const m of scheduled) {
    if (m.status !== 'scheduled') continue;
    const current = next.get(m.vehicleId);
    if (!current || m.scheduledOn < current.scheduledOn) next.set(m.vehicleId, m);
  }
  return next;
}

/** Overdue scheduled maintenances of a vehicle, oldest first. */
export function overdueMaintenances(maintenances: Maintenance[], today: string): Maintenance[] {
  return maintenances
    .filter((m) => getMaintenanceState(m, today) === 'overdue')
    .sort((a, b) => a.scheduledOn.localeCompare(b.scheduledOn));
}
