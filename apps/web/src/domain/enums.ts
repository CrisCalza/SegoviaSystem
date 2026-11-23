export const USER_ROLES = ['fleet_admin', 'operations', 'driver', 'observer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const VEHICLE_TYPES = [
  'truck',
  'refrigerated_truck',
  'van',
  'pickup',
  'motorcycle',
] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const FUEL_TYPES = ['diesel', 'gasoline', 'hybrid', 'electric'] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const VEHICLE_STATUSES = ['available', 'in_shop', 'out_of_service'] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const ATTACHMENT_KINDS = ['invoice', 'photo', 'other'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const MAINTENANCE_STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];
