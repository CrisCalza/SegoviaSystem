import { normalizeCode, type Vehicle } from '@/domain';
import {
  DuplicateValueError,
  NotFoundError,
  type CreateVehicleInput,
  type FileStorage,
  type UpdateVehicleInput,
  type UploadFile,
  type UploadOptions,
  type VehicleRepository,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

const byInternalCode = (a: Vehicle, b: Vehicle) =>
  a.internalCode.localeCompare(b.internalCode, 'es');

export class MockVehicleRepository implements VehicleRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly files: FileStorage,
  ) {}

  async listByFleet(fleetId: string): Promise<Vehicle[]> {
    return clone(
      this.db
        .read()
        .vehicles.filter((v) => v.fleetId === fleetId)
        .sort(byInternalCode),
    );
  }

  async listAll(): Promise<Vehicle[]> {
    return clone([...this.db.read().vehicles].sort(byInternalCode));
  }

  async getById(id: string): Promise<Vehicle | null> {
    const vehicle = this.db.read().vehicles.find((v) => v.id === id);
    return vehicle ? clone(vehicle) : null;
  }

  async isPlateTaken(plate: string, excludeVehicleId?: string): Promise<boolean> {
    const wanted = normalizeCode(plate);
    return this.db
      .read()
      .vehicles.some((v) => v.id !== excludeVehicleId && normalizeCode(v.plate) === wanted);
  }

  async isInternalCodeTaken(internalCode: string, excludeVehicleId?: string): Promise<boolean> {
    const wanted = normalizeCode(internalCode);
    return this.db
      .read()
      .vehicles.some((v) => v.id !== excludeVehicleId && normalizeCode(v.internalCode) === wanted);
  }

  async create(input: CreateVehicleInput): Promise<Vehicle> {
    this.assertFleetExists(input.fleetId);
    const normalized = this.normalize(input);
    await this.assertUnique(normalized);
    const now = nowIso();
    const vehicle: Vehicle = {
      ...normalized,
      circulationCard: null,
      id: newId('veh'),
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.vehicles.push(vehicle);
    });
    return clone(vehicle);
  }

  async update(id: string, input: UpdateVehicleInput): Promise<Vehicle> {
    const current = this.requireVehicle(id);
    if (input.fleetId !== undefined) this.assertFleetExists(input.fleetId);
    const normalized = this.normalize(input);
    await this.assertUnique(normalized, id);
    const updated: Vehicle = { ...current, ...normalized, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.vehicles = t.vehicles.map((v) => (v.id === id ? updated : v));
    });
    return clone(updated);
  }

  /** Cascades to parts, part attachments (records and files), maintenances and the card file. */
  async remove(id: string): Promise<void> {
    const vehicle = this.requireVehicle(id);
    const { parts, partAttachments } = this.db.read();
    const partIds = new Set(parts.filter((p) => p.vehicleId === id).map((p) => p.id));
    const fileIds = partAttachments.filter((a) => partIds.has(a.partId)).map((a) => a.file.id);
    if (vehicle.circulationCard) fileIds.push(vehicle.circulationCard.id);

    this.db.write((t) => {
      t.vehicles = t.vehicles.filter((v) => v.id !== id);
      t.parts = t.parts.filter((p) => p.vehicleId !== id);
      t.partAttachments = t.partAttachments.filter((a) => !partIds.has(a.partId));
      t.maintenances = t.maintenances.filter((m) => m.vehicleId !== id);
    });
    await Promise.all(fileIds.map((fileId) => this.files.remove(fileId)));
  }

  async setCirculationCard(
    id: string,
    file: UploadFile,
    options?: UploadOptions,
  ): Promise<Vehicle> {
    this.requireVehicle(id);
    const ref = await this.files.put(file, options);
    // Re-read: the vehicle may have changed (or been deleted) during the upload.
    const current = this.db.read().vehicles.find((v) => v.id === id);
    if (!current) {
      await this.files.remove(ref.id);
      throw new NotFoundError('Vehicle', id);
    }
    const previous = current.circulationCard;
    const updated: Vehicle = { ...current, circulationCard: ref, updatedAt: nowIso() };
    this.db.write((t) => {
      t.vehicles = t.vehicles.map((v) => (v.id === id ? updated : v));
    });
    if (previous) await this.files.remove(previous.id);
    return clone(updated);
  }

  async removeCirculationCard(id: string): Promise<Vehicle> {
    const current = this.requireVehicle(id);
    const previous = current.circulationCard;
    const updated: Vehicle = { ...current, circulationCard: null, updatedAt: nowIso() };
    this.db.write((t) => {
      t.vehicles = t.vehicles.map((v) => (v.id === id ? updated : v));
    });
    if (previous) await this.files.remove(previous.id);
    return clone(updated);
  }

  private requireVehicle(id: string): Vehicle {
    const vehicle = this.db.read().vehicles.find((v) => v.id === id);
    if (!vehicle) throw new NotFoundError('Vehicle', id);
    return vehicle;
  }

  private assertFleetExists(fleetId: string): void {
    if (!this.db.read().fleets.some((f) => f.id === fleetId)) {
      throw new NotFoundError('Fleet', fleetId);
    }
  }

  private normalize<T extends UpdateVehicleInput>(input: T): T {
    return {
      ...input,
      ...(input.plate !== undefined && { plate: normalizeCode(input.plate) }),
      ...(input.internalCode !== undefined && { internalCode: normalizeCode(input.internalCode) }),
    };
  }

  private async assertUnique(input: UpdateVehicleInput, excludeId?: string): Promise<void> {
    if (
      input.internalCode !== undefined &&
      (await this.isInternalCodeTaken(input.internalCode, excludeId))
    ) {
      throw new DuplicateValueError('internalCode', input.internalCode);
    }
    if (input.plate !== undefined && (await this.isPlateTaken(input.plate, excludeId))) {
      throw new DuplicateValueError('plate', input.plate);
    }
  }
}
