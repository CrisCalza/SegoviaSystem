import { createStore } from 'idb-keyval';
import type { CreateVehicleInput, UploadFile } from '../types';
import { withPermissions } from '../permissions-guard';
import { createMockServices } from './index';
import { MemoryStorage } from './memory-storage';
import { MOCK_SESSION_KEY } from './mock-auth-service';
import { MockDatabase } from './mock-database';
import { MockFileStorage } from './mock-file-storage';
import { MockUserStore } from './mock-users';

/** File storage on a fresh IndexedDB database (fake-indexeddb in tests), with no artificial delay. */
export function testFileStorage(
  dbName = `test-files-${crypto.randomUUID()}`,
  chunkDelayMs = 0,
): MockFileStorage {
  return new MockFileStorage({ store: createStore(dbName, 'files'), chunkDelayMs, chunks: 4 });
}

export interface TestServicesOptions {
  /** Sample account already signed in (default: the Admin); null = nobody. */
  signedInAs?: string | null;
  /** Apply the permission matrix like the app does (default: false, for repository tests). */
  guarded?: boolean;
}

/** Demo services on fresh storage, with a sample account already signed in. */
export function testServices(
  files: MockFileStorage = testFileStorage(),
  { signedInAs = 'admin@demo.segovia', guarded = false }: TestServicesOptions = {},
) {
  const db = new MockDatabase();
  const storage = new MemoryStorage();
  if (signedInAs) {
    const user = new MockUserStore(storage).byEmail(signedInAs);
    if (!user) throw new Error(`No sample account ${signedInAs}`);
    storage.setItem(MOCK_SESSION_KEY, JSON.stringify({ userId: user.id }));
  }
  const raw = createMockServices({ db, files, storage });
  return { db, files, storage, services: guarded ? withPermissions(raw) : raw };
}

export function makeFile(name: string, type: string, sizeBytes: number, fill = 7): UploadFile {
  const bytes = new Uint8Array(sizeBytes).fill(fill);
  const blob = new Blob([bytes], { type });
  return Object.assign(blob, { name });
}

export function vehicleInput(overrides: Partial<CreateVehicleInput> = {}): CreateVehicleInput {
  return {
    fleetId: 'fleet-1',
    internalCode: 'T-001',
    plate: 'C-999999',
    vin: null,
    brand: 'Isuzu',
    model: 'NPR',
    year: 2022,
    color: 'Blanco',
    type: 'truck',
    fuelType: 'diesel',
    mileageKm: 1000,
    status: 'available',
    notes: null,
    circulationCardExpiresOn: null,
    ...overrides,
  };
}
