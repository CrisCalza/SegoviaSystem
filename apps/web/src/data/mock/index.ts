import type { DataServices } from '../types';
import { MockAuthService } from './mock-auth-service';
import { MockDatabase } from './mock-database';
import { MockFleetRepository } from './mock-fleet-repository';
import { MockMaintenanceRepository } from './mock-maintenance-repository';
import { MockPartRepository } from './mock-part-repository';
import { MockVehicleRepository } from './mock-vehicle-repository';

export function createMockServices(db: MockDatabase = new MockDatabase()): DataServices {
  return {
    auth: new MockAuthService(),
    fleets: new MockFleetRepository(db),
    vehicles: new MockVehicleRepository(db),
    parts: new MockPartRepository(db),
    maintenances: new MockMaintenanceRepository(db),
  };
}

export { MockDatabase, MOCK_STORAGE_KEY } from './mock-database';
