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
