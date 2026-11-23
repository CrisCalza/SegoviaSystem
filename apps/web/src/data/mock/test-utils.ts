import { createStore } from 'idb-keyval';
import type { CreateVehicleInput, UploadFile } from '../types';
import { createMockServices } from './index';
import { MockDatabase } from './mock-database';
import { MockFileStorage } from './mock-file-storage';

/** File storage on a fresh IndexedDB database (fake-indexeddb in tests), with no artificial delay. */
export function testFileStorage(
  dbName = `test-files-${crypto.randomUUID()}`,
  chunkDelayMs = 0,
): MockFileStorage {
  return new MockFileStorage({ store: createStore(dbName, 'files'), chunkDelayMs, chunks: 4 });
}

export function testServices(files: MockFileStorage = testFileStorage()) {
  const db = new MockDatabase();
  return { db, files, services: createMockServices({ db, files }) };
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
