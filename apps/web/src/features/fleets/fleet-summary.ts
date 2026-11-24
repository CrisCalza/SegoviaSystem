import type { Maintenance, Vehicle } from '@/domain';
import { getMaintenanceState } from '@/features/maintenances/dates';

/** The four figures on top of /flotas. */
export interface FleetsSummary {
  vehicles: number;
  /** Scheduled maintenances whose date has passed. */
  overdue: number;
  /** Scheduled maintenances due within MAINTENANCE_DUE_SOON_DAYS (today included). */
  dueSoon: number;
  /** Vehicles with status "En taller". */
  inShop: number;
}

/** Vehicles of one fleet without / with a maintenance warning. */
export interface FleetHealth {
  total: number;
  /** No overdue and no due-soon scheduled maintenance. */
  upToDate: number;
  /** At least one overdue or due-soon scheduled maintenance. */
  withWarning: number;
}

/** Vehicle ids with at least one overdue or due-soon scheduled maintenance. */
function vehiclesWithWarning(scheduled: Maintenance[], today: string): Set<string> {
  const ids = new Set<string>();
  for (const m of scheduled) {
    if (m.status !== 'scheduled') continue;
    const state = getMaintenanceState(m, today);
    if (state === 'overdue' || state === 'due_soon') ids.add(m.vehicleId);
  }
  return ids;
}

export function summarizeFleets(
  vehicles: Pick<Vehicle, 'id' | 'status'>[],
  scheduled: Maintenance[],
  today: string,
): FleetsSummary {
  const known = new Set(vehicles.map((v) => v.id));
  let overdue = 0;
  let dueSoon = 0;
  for (const m of scheduled) {
    if (m.status !== 'scheduled' || !known.has(m.vehicleId)) continue;
    const state = getMaintenanceState(m, today);
    if (state === 'overdue') overdue++;
    else if (state === 'due_soon') dueSoon++;
  }
  return {
    vehicles: vehicles.length,
    overdue,
    dueSoon,
    inShop: vehicles.filter((v) => v.status === 'in_shop').length,
  };
}

/** Per fleet: how many vehicles are up to date and how many have a maintenance warning. */
export function healthByFleet(
  vehicles: Pick<Vehicle, 'id' | 'fleetId'>[],
  scheduled: Maintenance[],
  today: string,
): Map<string, FleetHealth> {
  const warned = vehiclesWithWarning(scheduled, today);
  const health = new Map<string, FleetHealth>();
  for (const v of vehicles) {
    const current = health.get(v.fleetId) ?? { total: 0, upToDate: 0, withWarning: 0 };
    const warning = warned.has(v.id);
    health.set(v.fleetId, {
      total: current.total + 1,
      upToDate: current.upToDate + (warning ? 0 : 1),
      withWarning: current.withWarning + (warning ? 1 : 0),
    });
  }
  return health;
}

const NO_VEHICLES: FleetHealth = { total: 0, upToDate: 0, withWarning: 0 };

export function healthFor(health: Map<string, FleetHealth>, fleetId: string): FleetHealth {
  return health.get(fleetId) ?? NO_VEHICLES;
}

/** Fraction for the progress bar (0 when the fleet has no vehicles). */
export function upToDateRatio({ total, upToDate }: FleetHealth): number {
  return total === 0 ? 0 : upToDate / total;
}
