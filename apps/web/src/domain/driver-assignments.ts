import type { VehicleStatus } from './enums';
import type { IsoDate, VehicleDriverAssignment } from './models';

/** Errors of assign_vehicle_driver / end_vehicle_driver (process 6), same codes as the database. */
export type DriverAssignmentErrorCode =
  | 'invalid_driver'
  | 'vehicle_out_of_service'
  | 'invalid_date'
  | 'already_assigned'
  | 'no_active_assignment';

type HistoryRow = Pick<VehicleDriverAssignment, 'employeeId' | 'assignedFrom' | 'assignedTo'>;

export interface AssignDriverCheck {
  /** Every assignment of the vehicle, in any order. */
  history: readonly HistoryRow[];
  vehicleStatus: VehicleStatus;
  /** The employee is active and has the driver role. */
  isActiveDriver: boolean;
  employeeId: string;
  assignedFrom: IsoDate;
  /** Today in El Salvador. */
  today: IsoDate;
}

/** The latest assignment of a vehicle (by start date), or null. */
export function latestAssignment<T extends Pick<VehicleDriverAssignment, 'assignedFrom'>>(
  history: readonly T[],
): T | null {
  let latest: T | null = null;
  for (const a of history) if (latest === null || a.assignedFrom > latest.assignedFrom) latest = a;
  return latest;
}

/**
 * The first rule assign_vehicle_driver breaks, in the same order as the database, or null.
 * invalid_date: after today, not after the start of the latest assignment, or (when that one
 * is closed) not after its end. Future starts are refused because an open assignment is the
 * current one.
 */
export function assignDriverError(check: AssignDriverCheck): DriverAssignmentErrorCode | null {
  if (!check.isActiveDriver) return 'invalid_driver';
  if (check.vehicleStatus === 'out_of_service') return 'vehicle_out_of_service';
  const last = latestAssignment(check.history);
  if (
    check.assignedFrom > check.today ||
    (last !== null && check.assignedFrom <= last.assignedFrom) ||
    (last !== null && last.assignedTo !== null && check.assignedFrom <= last.assignedTo)
  ) {
    return 'invalid_date';
  }
  if (last !== null && last.assignedTo === null && last.employeeId === check.employeeId) {
    return 'already_assigned';
  }
  return null;
}

/** The earliest start date a new assignment may have (null: no limit, up to today). */
export function earliestAssignmentDate(
  history: readonly HistoryRow[],
  addDays: (iso: IsoDate, days: number) => IsoDate,
): IsoDate | null {
  const last = latestAssignment(history);
  if (last === null) return null;
  const after =
    last.assignedTo !== null && last.assignedTo > last.assignedFrom
      ? last.assignedTo
      : last.assignedFrom;
  return addDays(after, 1);
}
