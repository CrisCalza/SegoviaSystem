import { can, type Capability } from '@/domain';
import { ForbiddenError } from './errors';
import type {
  AuthService,
  DataServices,
  DemoControls,
  FileStorage,
  FleetRepository,
  MaintenanceRepository,
  PartRepository,
  UserRepository,
  VehicleRepository,
} from './types';

/**
 * The capability each method needs, the same rules as the database policies. Every method of
 * every repository is listed (the types make a missing one a compile error).
 */
type CapabilityMap<T> = { [K in keyof T]-?: Capability };

const FLEETS: CapabilityMap<FleetRepository> = {
  list: 'data.read',
  listWithStats: 'data.read',
  getById: 'data.read',
  create: 'fleets.manage',
  update: 'fleets.manage',
  remove: 'fleets.manage',
};

const VEHICLES: CapabilityMap<VehicleRepository> = {
  listByFleet: 'data.read',
  listAll: 'data.read',
  getById: 'data.read',
  isPlateTaken: 'data.read',
  isInternalCodeTaken: 'data.read',
  create: 'vehicles.create',
  update: 'vehicles.edit',
  remove: 'vehicles.delete',
  // Uploading or replacing a file is editing; removing one is deleting.
  setCirculationCard: 'files.upload',
  addPhoto: 'files.upload',
  setPrimaryPhoto: 'files.upload',
  setPlateImage: 'files.upload',
  removeCirculationCard: 'files.delete',
  removePhoto: 'files.delete',
  removePlateImage: 'files.delete',
};

const PARTS: CapabilityMap<PartRepository> = {
  listByVehicle: 'data.read',
  getById: 'data.read',
  listAttachments: 'data.read',
  create: 'parts.create',
  update: 'parts.edit',
  remove: 'parts.delete',
  addAttachment: 'files.upload',
  updateAttachment: 'parts.edit',
  removeAttachment: 'files.delete',
};

const MAINTENANCES: CapabilityMap<MaintenanceRepository> = {
  listByVehicle: 'data.read',
  listScheduled: 'data.read',
  getById: 'data.read',
  create: 'maintenances.create',
  update: 'maintenances.edit',
  complete: 'maintenances.edit',
  cancel: 'maintenances.edit',
  remove: 'maintenances.delete',
};

const FILES: CapabilityMap<FileStorage> = {
  get: 'data.read',
  put: 'files.upload',
  remove: 'files.delete',
};

const USERS: CapabilityMap<UserRepository> = {
  list: 'users.manage',
  assignRole: 'users.manage',
  setActive: 'users.manage',
};

const DEMO: CapabilityMap<DemoControls> = {
  reset: 'demo.delete',
};

type AnyMethod = (...args: unknown[]) => unknown;

function guard<T extends object>(
  target: T,
  map: CapabilityMap<T>,
  check: (capability: Capability) => Promise<void>,
): T {
  const guarded: Partial<Record<keyof T, AnyMethod>> = {};
  for (const key of Object.keys(map) as Array<keyof T>) {
    const method = target[key] as unknown as AnyMethod;
    guarded[key] = async (...args: unknown[]) => {
      await check(map[key]);
      return method.apply(target, args);
    };
  }
  return guarded as unknown as T;
}

/**
 * Applies the permission matrix of the signed-in user to every call of the demo data layer,
 * whether the login is the demo one or real Supabase Auth: a call without the capability throws
 * ForbiddenError before touching any data.
 */
export function withPermissions(services: DataServices): DataServices {
  const auth: AuthService = services.auth;
  const check = async (capability: Capability) => {
    const user = await auth.getCurrentUser();
    if (!can(user, capability)) throw new ForbiddenError(capability);
  };
  return {
    auth,
    users: guard(services.users, USERS, check),
    files: guard(services.files, FILES, check),
    fleets: guard(services.fleets, FLEETS, check),
    vehicles: guard(services.vehicles, VEHICLES, check),
    parts: guard(services.parts, PARTS, check),
    maintenances: guard(services.maintenances, MAINTENANCES, check),
    demo: services.demo ? guard(services.demo, DEMO, check) : undefined,
  };
}
