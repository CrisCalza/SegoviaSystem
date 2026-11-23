import type { DataServices } from '../types';
import { MockAuthService } from './mock-auth-service';
import { MockDatabase } from './mock-database';
import { MockFileStorage } from './mock-file-storage';
import { MockFleetRepository } from './mock-fleet-repository';
import { MockMaintenanceRepository } from './mock-maintenance-repository';
import { MockPartRepository } from './mock-part-repository';
import { MockVehicleRepository } from './mock-vehicle-repository';

export interface MockServicesOptions {
  db?: MockDatabase;
  files?: MockFileStorage;
}

export function createMockServices(options: MockServicesOptions = {}): DataServices {
  const db = options.db ?? new MockDatabase();
  const files = options.files ?? new MockFileStorage();
  return {
    auth: new MockAuthService(),
    files,
    fleets: new MockFleetRepository(db),
    vehicles: new MockVehicleRepository(db, files),
    parts: new MockPartRepository(db, files),
    maintenances: new MockMaintenanceRepository(db),
    demo: {
      // Restores data (localStorage) and files (IndexedDB). The session key is left untouched.
      async reset() {
        await files.clear();
        db.reset();
      },
    },
  };
}

export { MockDatabase, MOCK_STORAGE_KEY } from './mock-database';
export { MockFileStorage } from './mock-file-storage';
