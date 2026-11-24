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
