import { can, type Capability } from '@/domain';
import { ForbiddenError } from './errors';
import type {
  AuthService,
  CatalogRepository,
  CatalogRepositories,
  DataServices,
  EmployeeRepository,
  VehicleDriverRepository,
  DemoControls,
  FileStorage,
  SampleVehicleControls,
  FleetRepository,
  MaintenanceRepository,
  PartRepository,
  SupplierRepository,
  PurchaseRepository,
  InventoryRepository,
  DiagnosisRepository,
  WorkOrderRepository,
  MaintenanceTypePartRepository,
  AuditRepository,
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
  // "Trasladar a otra flota": an ordinary edit of fleet_id (process 6).
  moveToFleet: 'vehicles.edit',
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
  list: 'data.read',
  getById: 'data.read',
  isCodeTaken: 'data.read',
  listFiles: 'data.read',
  listCompatibility: 'data.read',
  listAllCompatibility: 'data.read',
  create: 'parts.create',
  update: 'parts.edit',
  remove: 'parts.delete',
  // Files: adding and changing the kind is editing (files.upload); removing is files.delete.
  addFile: 'files.upload',
  setFileKind: 'files.upload',
  removeFile: 'files.delete',
  // part_compatibility: insert parts.create and update parts.edit (both for an upsert).
  setCompatibility: 'parts.edit',
  removeCompatibility: 'parts.delete',
  listCompatibleForVehicle: 'data.read',
  // Insert only (parts.create in the database); every role with parts.edit also has parts.create.
  addCompatibilityBatch: 'parts.edit',
};

const SUPPLIERS: CapabilityMap<SupplierRepository> = {
  list: 'data.read',
  getById: 'data.read',
  listBranches: 'data.read',
  listSalespeople: 'data.read',
  listAssignments: 'data.read',
  listSupplierParts: 'data.read',
  create: 'suppliers.manage',
  update: 'suppliers.manage',
  remove: 'suppliers.manage',
  createBranch: 'suppliers.manage',
  updateBranch: 'suppliers.manage',
  removeBranch: 'suppliers.manage',
  createSalesperson: 'suppliers.manage',
  updateSalesperson: 'suppliers.manage',
  moveSalesperson: 'suppliers.manage',
  setSupplierPart: 'suppliers.manage',
  removeSupplierPart: 'suppliers.manage',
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
  getUrl: 'data.read',
  put: 'files.upload',
  remove: 'files.delete',
};

const USERS: CapabilityMap<UserRepository> = {
  list: 'users.manage',
  assignRole: 'users.manage',
  setActive: 'users.manage',
};

const EMPLOYEES: CapabilityMap<EmployeeRepository> = {
  listRoles: 'data.read',
  list: 'data.read',
  getById: 'data.read',
  create: 'employees.manage',
  update: 'employees.manage',
  remove: 'employees.manage',
  // employees.profile_id: only users.manage (trigger employees_guard_profile).
  linkAccount: 'users.manage',
};

/** Every catalog: read with data.read, write with catalogs.manage. */
const CATALOG: Record<keyof CatalogRepository<unknown, unknown>, Capability> = {
  list: 'data.read',
  create: 'catalogs.manage',
  update: 'catalogs.manage',
  remove: 'catalogs.manage',
};

const PURCHASES: CapabilityMap<PurchaseRepository> = {
  list: 'data.read',
  getById: 'data.read',
  listTotals: 'data.read',
  listItems: 'data.read',
  listFiles: 'data.read',
  create: 'purchases.create',
  update: 'purchases.edit',
  send: 'purchases.edit',
  addItem: 'purchases.edit',
  updateItem: 'purchases.edit',
  removeItem: 'purchases.edit',
  // The guard trigger also checks purchases.cancel inside (assert_capability).
  cancel: 'purchases.cancel',
  remove: 'purchases.delete',
  receive: 'purchases.receive',
  addFile: 'files.upload',
  removeFile: 'files.delete',
};

const INVENTORY: CapabilityMap<InventoryRepository> = {
  listStock: 'data.read',
  listMovements: 'data.read',
  lastPurchasePrices: 'data.read',
  adjust: 'inventory.adjust',
};

const DIAGNOSES: CapabilityMap<DiagnosisRepository> = {
  list: 'data.read',
  getById: 'data.read',
  listItems: 'data.read',
  create: 'diagnoses.create',
  update: 'diagnoses.edit',
  setItem: 'diagnoses.edit',
  removeItem: 'diagnoses.edit',
  // The guard trigger checks diagnoses.approve inside when rejecting.
  reject: 'diagnoses.approve',
  approve: 'diagnoses.approve',
  remove: 'diagnoses.delete',
};

const WORK_ORDERS: CapabilityMap<WorkOrderRepository> = {
  list: 'data.read',
  getById: 'data.read',
  listTotals: 'data.read',
  listItems: 'data.read',
  partHistory: 'data.read',
  create: 'workorders.create',
  update: 'workorders.edit',
  start: 'workorders.edit',
  addItem: 'workorders.edit',
  updateItem: 'workorders.edit',
  removeItem: 'workorders.edit',
  close: 'workorders.close',
  cancel: 'workorders.cancel',
  remove: 'workorders.delete',
  createForMaintenance: 'workorders.create',
};

const MAINTENANCE_TYPE_PARTS: CapabilityMap<MaintenanceTypePartRepository> = {
  list: 'data.read',
  set: 'catalogs.manage',
  remove: 'catalogs.manage',
};

const AUDIT: CapabilityMap<AuditRepository> = {
  list: 'audit.read',
};

const VEHICLE_DRIVERS: CapabilityMap<VehicleDriverRepository> = {
  listByVehicle: 'data.read',
  listCurrentByEmployee: 'data.read',
  assign: 'vehicles.edit',
  end: 'vehicles.edit',
};

const DEMO: CapabilityMap<DemoControls> = {
  reset: 'demo.delete',
};

const SAMPLE_VEHICLES: CapabilityMap<SampleVehicleControls> = {
  count: 'demo.delete',
  removeAll: 'demo.delete',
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

function guardCatalogs(
  catalogs: CatalogRepositories,
  check: (capability: Capability) => Promise<void>,
): CatalogRepositories {
  return {
    vehicleModels: guard(catalogs.vehicleModels, CATALOG, check),
    partCategories: guard(catalogs.partCategories, CATALOG, check),
    units: guard(catalogs.units, CATALOG, check),
    maintenanceTypes: guard(catalogs.maintenanceTypes, CATALOG, check),
  };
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
    mode: services.mode,
    auth,
    users: guard(services.users, USERS, check),
    files: guard(services.files, FILES, check),
    fleets: guard(services.fleets, FLEETS, check),
    vehicles: guard(services.vehicles, VEHICLES, check),
    parts: guard(services.parts, PARTS, check),
    suppliers: guard(services.suppliers, SUPPLIERS, check),
    purchases: guard(services.purchases, PURCHASES, check),
    inventory: guard(services.inventory, INVENTORY, check),
    diagnoses: guard(services.diagnoses, DIAGNOSES, check),
    workOrders: guard(services.workOrders, WORK_ORDERS, check),
    maintenanceTypeParts: guard(services.maintenanceTypeParts, MAINTENANCE_TYPE_PARTS, check),
    audit: guard(services.audit, AUDIT, check),
    maintenances: guard(services.maintenances, MAINTENANCES, check),
    employees: guard(services.employees, EMPLOYEES, check),
    catalogs: guardCatalogs(services.catalogs, check),
    vehicleDrivers: guard(services.vehicleDrivers, VEHICLE_DRIVERS, check),
    demo: services.demo ? guard(services.demo, DEMO, check) : undefined,
    sampleVehicles: services.sampleVehicles
      ? guard(services.sampleVehicles, SAMPLE_VEHICLES, check)
      : undefined,
  };
}
