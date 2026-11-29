import type { DataServices } from '../types';
import { MockAuthService } from './mock-auth-service';
import { createMockCatalogs } from './mock-catalog-repositories';
import { MockDatabase } from './mock-database';
import { MockEmployeeRepository } from './mock-employee-repository';
import { MockFileStorage } from './mock-file-storage';
import { MockFleetRepository } from './mock-fleet-repository';
import { MockMaintenanceRepository } from './mock-maintenance-repository';
import { MockPartRepository } from './mock-part-repository';
import { MockInventoryRepository, MockPurchaseRepository } from './mock-purchase-repository';
import { MockDiagnosisRepository, MockWorkOrderRepository } from './mock-workshop-repository';
import { MockAuditRepository, MockMaintenanceTypePartRepository } from './mock-audit';
import { MockSupplierRepository } from './mock-supplier-repository';
import { MockUserRepository } from './mock-user-repository';
import { MockUserStore } from './mock-users';
import { MockVehicleDriverRepository } from './mock-vehicle-driver-repository';
import { MockVehicleRepository } from './mock-vehicle-repository';

export interface MockServicesOptions {
  db?: MockDatabase;
  files?: MockFileStorage;
  /** Where the session and the sample users live (localStorage by default). */
  storage?: Storage | null;
  /** Clock for "today" in driver assignments and completions (tests pin it). */
  now?: () => Date;
}

/**
 * Demo data layer without permission checks (repository tests use it directly). The app wraps
 * it with withPermissions() in createDataServices().
 */
export function createMockServices(options: MockServicesOptions = {}): DataServices {
  const db = options.db ?? new MockDatabase();
  const files = options.files ?? new MockFileStorage();
  const storage =
    options.storage !== undefined
      ? options.storage
      : typeof localStorage === 'undefined'
        ? null
        : localStorage;
  const userStore = new MockUserStore(storage);
  const auth = new MockAuthService(storage, userStore);
  db.actor = () => auth.sessionUserId();
  const currentUserId = async () => (await auth.getCurrentUser())?.id ?? 'unknown';
  const can = async (capability: string) =>
    ((await auth.getCurrentUser())?.capabilities as string[] | undefined)?.includes(capability) ??
    false;
  return {
    mode: 'mock',
    auth,
    users: new MockUserRepository(userStore),
    files,
    fleets: new MockFleetRepository(db),
    vehicles: new MockVehicleRepository(db, files),
    parts: new MockPartRepository(db, files),
    suppliers: new MockSupplierRepository(db, options.now),
    purchases: new MockPurchaseRepository(db, files, currentUserId, can, options.now),
    inventory: new MockInventoryRepository(db, currentUserId, options.now),
    diagnoses: new MockDiagnosisRepository(db, currentUserId, can, options.now),
    workOrders: new MockWorkOrderRepository(db, currentUserId, can, options.now),
    maintenanceTypeParts: new MockMaintenanceTypePartRepository(db),
    audit: new MockAuditRepository(db, can),
    maintenances: new MockMaintenanceRepository(db, options.now),
    employees: new MockEmployeeRepository(db),
    catalogs: createMockCatalogs(db),
    vehicleDrivers: new MockVehicleDriverRepository(db, options.now),
    demo: {
      // Restores data (localStorage), files (IndexedDB) and the sample users' roles.
      // The session key is left untouched.
      async reset() {
        await files.clear();
        db.reset();
        userStore.reset();
      },
    },
  };
}

export { MockDatabase, MOCK_STORAGE_KEY } from './mock-database';
export { MockFileStorage } from './mock-file-storage';
export { MOCK_SESSION_KEY, MockAuthService } from './mock-auth-service';
export { DEFAULT_DEMO_USERS, DEMO_PASSWORD, MOCK_USERS_KEY, MockUserStore } from './mock-users';
export { MemoryStorage } from './memory-storage';
