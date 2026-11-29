export class NotFoundError extends Error {
  constructor(
    readonly entity: string,
    readonly id: string,
  ) {
    super(`${entity} not found: ${id}`);
    this.name = 'NotFoundError';
  }
}

export type UniqueVehicleField = 'plate' | 'internalCode';

/** A unique value (plate, internal code) already exists. */
export class DuplicateValueError extends Error {
  constructor(
    readonly field: UniqueVehicleField,
    readonly value: string,
  ) {
    super(`Duplicate ${field}: ${value}`);
    this.name = 'DuplicateValueError';
  }
}

/** A fleet cannot be deleted while it still has vehicles. */
export class FleetHasVehiclesError extends Error {
  constructor(
    readonly fleetId: string,
    readonly vehicleCount: number,
  ) {
    super(`Fleet ${fleetId} still has ${vehicleCount} vehicle(s)`);
    this.name = 'FleetHasVehiclesError';
  }
}

/** The action requires a scheduled maintenance (it is already done or cancelled). */
export class MaintenanceNotScheduledError extends Error {
  constructor(readonly maintenanceId: string) {
    super(`Maintenance ${maintenanceId} is not scheduled`);
    this.name = 'MaintenanceNotScheduledError';
  }
}

/** Truck photos allowed per vehicle (demo limit). */
export const MAX_VEHICLE_PHOTOS = 12;

/** The vehicle already has the maximum number of truck photos. */
export class PhotoLimitError extends Error {
  constructor(
    readonly vehicleId: string,
    readonly max: number,
  ) {
    super(`Vehicle ${vehicleId} already has ${max} photos`);
    this.name = 'PhotoLimitError';
  }
}

/** Wrong email or password (the same message for both, on purpose). */
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password');
    this.name = 'InvalidCredentialsError';
  }
}

/** Supabase Auth: the account exists but its email is not confirmed yet. */
export class EmailNotConfirmedError extends Error {
  constructor() {
    super('Email not confirmed');
    this.name = 'EmailNotConfirmedError';
  }
}

/** The auth server could not be reached. */
export class AuthNetworkError extends Error {
  constructor() {
    super('Auth server unreachable');
    this.name = 'AuthNetworkError';
  }
}

/** Signed in, but the account may not use the web app (inactive or reserved role). */
export class AccessDeniedError extends Error {
  constructor(readonly reason: 'inactive' | 'role') {
    super(`Access denied: ${reason}`);
    this.name = 'AccessDeniedError';
  }
}

/** The signed-in user's role lacks the capability for this action. */
export class ForbiddenError extends Error {
  constructor(readonly capability: string) {
    super(`Missing capability: ${capability}`);
    this.name = 'ForbiddenError';
  }
}

/** The change would leave no active Admin. */
export class LastAdminError extends Error {
  constructor() {
    super('At least one active Admin must remain');
    this.name = 'LastAdminError';
  }
}

/** Only fleet_admin, manager and operator can be assigned. */
export class InvalidRoleError extends Error {
  constructor(readonly role: string) {
    super(`Role cannot be assigned: ${role}`);
    this.name = 'InvalidRoleError';
  }
}

/**
 * A business rule of the database refused the change. `code` is the same text the database
 * raises (process 6 functions, triggers) or the name of the constraint family:
 *   invalid_driver, vehicle_out_of_service, invalid_date, already_assigned,
 *   no_active_assignment (assign_vehicle_driver / end_vehicle_driver);
 *   supervisor_cycle (employees_prevent_cycle);
 *   in_use (a RESTRICT foreign key: something still uses the row);
 *   duplicate (a unique value, ignoring case, already exists);
 *   account_taken (the app account is already linked to another employee);
 *   completed_on_required, completed_on_in_future (complete_maintenance);
 *   file_not_uploaded, file_path_outside_folder, file_queued_for_deletion (file references);
 *   invalid_active (set_user_active);
 *   invalid_value (a CHECK constraint or a value the database could not read);
 *   invalid_salesperson, invalid_branch, already_in_branch (move_salesperson);
 *   order_* , cancel_reason_required, invalid_status_change, use_function, invoice_number_required,
 *   duplicate_invoice (process 3); invalid_part, invalid_quantity, reason_required,
 *   negative_stock, append_only (process 5); diagnosis_*, invalid_mechanic,
 *   reject_reason_required (process 1); order_not_open, invalid_mileage, insufficient_stock
 *   (process 4; insufficient_stock carries the JSON list of {part_id, missing} as detail).
 */
export const RULE_ERROR_CODES = [
  'invalid_driver',
  'vehicle_out_of_service',
  'invalid_date',
  'already_assigned',
  'no_active_assignment',
  'supervisor_cycle',
  'in_use',
  'duplicate',
  'account_taken',
  'completed_on_required',
  'completed_on_in_future',
  'file_not_uploaded',
  'file_path_outside_folder',
  'file_queued_for_deletion',
  'invalid_active',
  'invalid_value',
  'invalid_salesperson',
  'invalid_branch',
  'already_in_branch',
  'order_not_editable',
  'ordered_on_required',
  'order_without_items',
  'cancel_reason_required',
  'invalid_status_change',
  'order_not_sent',
  'invoice_number_required',
  'duplicate_invoice',
  'use_function',
  'invalid_part',
  'invalid_quantity',
  'reason_required',
  'negative_stock',
  'append_only',
  'diagnosis_not_open',
  'diagnosis_without_items',
  'invalid_mechanic',
  'reject_reason_required',
  'diagnosis_not_editable',
  'order_not_open',
  'invalid_mileage',
  'insufficient_stock',
  'maintenance_already_has_order',
  'vehicle_has_history',
  'invalid_file_type',
] as const;
export type RuleErrorCode = (typeof RULE_ERROR_CODES)[number];

export class RuleError extends Error {
  constructor(
    readonly code: RuleErrorCode,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'RuleError';
  }
}

/** The session expired or was revoked while using the app: sign in again. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Session expired');
    this.name = 'SessionExpiredError';
  }
}

/** The data server could not be reached (network error, timeout). */
export class DataNetworkError extends Error {
  constructor() {
    super('Data server unreachable');
    this.name = 'DataNetworkError';
  }
}
