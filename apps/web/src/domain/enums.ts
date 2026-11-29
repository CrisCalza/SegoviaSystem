/**
 * Roles stored in profiles.role. Only the three internal roles use the web app; driver,
 * observer and the older operations value are reserved and have no capabilities.
 */
export const USER_ROLES = [
  'fleet_admin',
  'manager',
  'operator',
  'operations',
  'driver',
  'observer',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Roles an Admin can assign from the Usuarios screen. */
export const INTERNAL_ROLES = ['fleet_admin', 'manager', 'operator'] as const;
export type InternalRole = (typeof INTERNAL_ROLES)[number];

/** What a role may do; the same list as public.role_capabilities. */
export const CAPABILITIES = [
  'data.read',
  'fleets.manage',
  'vehicles.create',
  'vehicles.edit',
  'vehicles.delete',
  'files.upload',
  'files.delete',
  'parts.create',
  'parts.edit',
  'parts.delete',
  'maintenances.create',
  'maintenances.edit',
  'maintenances.delete',
  'users.manage',
  'demo.delete',
  'catalogs.manage',
  'employees.manage',
  'suppliers.manage',
  'purchases.create',
  'purchases.edit',
  'purchases.receive',
  'purchases.cancel',
  'purchases.delete',
  'inventory.adjust',
  'diagnoses.create',
  'diagnoses.edit',
  'diagnoses.approve',
  'diagnoses.delete',
  'workorders.create',
  'workorders.edit',
  'workorders.close',
  'workorders.cancel',
  'workorders.delete',
  'audit.read',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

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

export const PART_FILE_KINDS = ['photo', 'datasheet', 'other'] as const;
export type PartFileKind = (typeof PART_FILE_KINDS)[number];

/** Stored statuses. "Próximo" and "Vencido" are derived from scheduled + date (see features/maintenances/dates.ts). */
export const MAINTENANCE_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

/** employee_roles.code: the role of an employee (not an app role). */
export const EMPLOYEE_ROLE_CODES = ['buyer', 'mechanic', 'driver', 'administrator'] as const;
export type EmployeeRoleCode = (typeof EMPLOYEE_ROLE_CODES)[number];

export const PURCHASE_ORDER_STATUSES = ['draft', 'sent', 'received', 'cancelled'] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const PURCHASE_FILE_KINDS = ['invoice', 'other'] as const;
export type PurchaseFileKind = (typeof PURCHASE_FILE_KINDS)[number];

/** purchase: received order; work: closed work order (phase D); adjustment: with a reason. */
export const DIAGNOSIS_STATUSES = ['open', 'approved', 'rejected', 'closed'] as const;
export type DiagnosisStatus = (typeof DIAGNOSIS_STATUSES)[number];

export const WORK_ORDER_STATUSES = ['open', 'in_progress', 'closed', 'cancelled'] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const MOVEMENT_KINDS = ['purchase', 'work', 'adjustment'] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];
