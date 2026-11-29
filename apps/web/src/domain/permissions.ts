import type { Capability, UserRole } from './enums';
import type { AppUser } from './models';

/**
 * Permission matrix, the same as public.role_capabilities (a PGlite test compares both).
 * Admin: everything. Jefatura: everything but fleets, users and sample data. Operario: read,
 * upload / replace files, create and edit parts and maintenances. Reserved roles: nothing.
 */
export const ROLE_CAPABILITIES: Record<UserRole, readonly Capability[]> = {
  fleet_admin: [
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
  ],
  manager: [
    'data.read',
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
  ],
  operator: [
    'data.read',
    'files.upload',
    'parts.create',
    'parts.edit',
    'maintenances.create',
    'maintenances.edit',
    'purchases.create',
    'purchases.edit',
    'purchases.receive',
    'diagnoses.create',
    'diagnoses.edit',
    'workorders.edit',
    'workorders.close',
  ],
  operations: [],
  driver: [],
  observer: [],
};

/** Capabilities of a profile: those of its role, or none while it is inactive. */
export function capabilitiesFor(role: UserRole, isActive: boolean): Capability[] {
  return isActive ? [...ROLE_CAPABILITIES[role]] : [];
}

/** True when the user may do this. No user, no capability. */
export function can(
  user: Pick<AppUser, 'capabilities'> | null | undefined,
  capability: Capability,
) {
  return user?.capabilities.includes(capability) ?? false;
}

export type AccessDeniedReason = 'inactive' | 'role';

/**
 * Why a signed-in user cannot use the web app, or null when they can. Needs data.read:
 * inactive accounts and reserved roles (driver, observer, operations) are refused.
 */
export function accessDeniedReason(
  user: Pick<AppUser, 'isActive' | 'capabilities'>,
): AccessDeniedReason | null {
  if (!user.isActive) return 'inactive';
  if (!user.capabilities.includes('data.read')) return 'role';
  return null;
}

export function canUseWeb(user: Pick<AppUser, 'isActive' | 'capabilities'> | null | undefined) {
  return user ? accessDeniedReason(user) === null : false;
}
