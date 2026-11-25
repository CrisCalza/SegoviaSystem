import { normalizeCode, type StoredFileRef, type Vehicle, type VehiclePhoto } from '@/domain';
import {
  DuplicateValueError,
  MAX_VEHICLE_PHOTOS,
  NotFoundError,
  PhotoLimitError,
  type CreateVehicleInput,
  type FileStorage,
  type UpdateVehicleInput,
  type UploadFile,
  type UploadOptions,
  type VehicleRepository,
} from '../types';
import type { VehicleRow } from '../seed';
import { clone, newId, nowIso, type MockDatabase, type MockTables } from './mock-database';

type SingleFileField = 'circulationCard' | 'plateImage';

/** Ids of every file that belongs directly to the vehicle (card, photos, plate). */
function vehicleFileIds(vehicle: VehicleRow): string[] {
  const refs: (StoredFileRef | null)[] = [
    vehicle.circulationCard,
    vehicle.plateImage,
    ...vehicle.photos.map((p) => p.file),
  ];
  return refs.filter((r): r is StoredFileRef => r !== null).map((r) => r.id);
}

const byInternalCode = (a: VehicleRow, b: VehicleRow) =>
  a.internalCode.localeCompare(b.internalCode, 'es');

/** Joins brand and model from vehicle_models, as the database read does. */
export function toVehicle(row: VehicleRow, tables: Readonly<MockTables>): Vehicle {
  const model = tables.vehicleModels.find((m) => m.id === row.modelId);
  return clone({ ...row, brand: model?.brand ?? '', model: model?.model ?? '' });
}

export class MockVehicleRepository implements VehicleRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly files: FileStorage,
  ) {}

  async listByFleet(fleetId: string): Promise<Vehicle[]> {
    const tables = this.db.read();
    return tables.vehicles
      .filter((v) => v.fleetId === fleetId)
      .sort(byInternalCode)
      .map((v) => toVehicle(v, tables));
  }

  async listAll(): Promise<Vehicle[]> {
    const tables = this.db.read();
    return [...tables.vehicles].sort(byInternalCode).map((v) => toVehicle(v, tables));
  }

  async getById(id: string): Promise<Vehicle | null> {
    const tables = this.db.read();
    const vehicle = tables.vehicles.find((v) => v.id === id);
    return vehicle ? toVehicle(vehicle, tables) : null;
  }

  /** One write: either every vehicle moves or none does. */
  async moveToFleet(vehicleIds: string[], fleetId: string): Promise<void> {
    this.assertFleetExists(fleetId);
    for (const id of vehicleIds) this.requireVehicle(id);
    const ids = new Set(vehicleIds);
    const now = nowIso();
    this.db.write((t) => {
      t.vehicles = t.vehicles.map((v) => (ids.has(v.id) ? { ...v, fleetId, updatedAt: now } : v));
    });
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
    this.assertModelExists(input.modelId);
    const normalized = this.normalize(input);
    await this.assertUnique(normalized);
    const now = nowIso();
    const vehicle: VehicleRow = {
      ...normalized,
      circulationCard: null,
      photos: [],
      plateImage: null,
      id: newId('veh'),
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.vehicles.push(vehicle);
    });
    return toVehicle(vehicle, this.db.read());
  }

  async update(id: string, input: UpdateVehicleInput): Promise<Vehicle> {
    const current = this.requireVehicle(id);
    if (input.fleetId !== undefined) this.assertFleetExists(input.fleetId);
    if (input.modelId !== undefined) this.assertModelExists(input.modelId);
    const normalized = this.normalize(input);
    await this.assertUnique(normalized, id);
    const updated: VehicleRow = { ...current, ...normalized, id, updatedAt: nowIso() };
    return this.save(updated);
  }

  /**
   * Cascades to parts, part attachments (records and files), maintenances, driver assignments and
   * every vehicle file.
   */
  async remove(id: string): Promise<void> {
    const vehicle = this.requireVehicle(id);
    const { parts, partAttachments } = this.db.read();
    const partIds = new Set(parts.filter((p) => p.vehicleId === id).map((p) => p.id));
    const fileIds = partAttachments.filter((a) => partIds.has(a.partId)).map((a) => a.file.id);
    fileIds.push(...vehicleFileIds(vehicle));

    this.db.write((t) => {
      t.vehicles = t.vehicles.filter((v) => v.id !== id);
      t.parts = t.parts.filter((p) => p.vehicleId !== id);
      t.partAttachments = t.partAttachments.filter((a) => !partIds.has(a.partId));
      t.maintenances = t.maintenances.filter((m) => m.vehicleId !== id);
      t.vehicleDrivers = t.vehicleDrivers.filter((d) => d.vehicleId !== id);
    });
    await Promise.all(fileIds.map((fileId) => this.files.remove(fileId)));
  }

  async setCirculationCard(
    id: string,
    file: UploadFile,
    options?: UploadOptions,
  ): Promise<Vehicle> {
    return this.replaceSingleFile(id, 'circulationCard', file, options);
  }

  async removeCirculationCard(id: string): Promise<Vehicle> {
    return this.clearSingleFile(id, 'circulationCard');
  }

  async setPlateImage(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle> {
    return this.replaceSingleFile(id, 'plateImage', file, options);
  }

  async removePlateImage(id: string): Promise<Vehicle> {
    return this.clearSingleFile(id, 'plateImage');
  }

  async addPhoto(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle> {
    this.assertPhotoRoom(this.requireVehicle(id));
    const ref = await this.files.put(file, options);
    // Re-read: the vehicle may have changed (or been deleted) during the upload.
    const current = this.db.read().vehicles.find((v) => v.id === id);
    try {
      if (!current) throw new NotFoundError('Vehicle', id);
      this.assertPhotoRoom(current); // parallel uploads may have filled it meanwhile
    } catch (error) {
      await this.files.remove(ref.id);
      throw error;
    }
    const now = nowIso();
    const photo: VehiclePhoto = {
      id: newId('photo'),
      file: ref,
      isPrimary: current.photos.length === 0,
      createdAt: now,
    };
    return this.save({ ...current, photos: [...current.photos, photo], updatedAt: now });
  }

  async removePhoto(id: string, photoId: string): Promise<Vehicle> {
    const current = this.requireVehicle(id);
    const photo = this.requirePhoto(current, photoId);
    const remaining = current.photos
      .filter((p) => p.id !== photoId)
      // Photos are kept oldest first, so the oldest remaining one inherits "primary".
      .map((p, index) => (photo.isPrimary && index === 0 ? { ...p, isPrimary: true } : p));
    const updated = this.save({ ...current, photos: remaining, updatedAt: nowIso() });
    await this.files.remove(photo.file.id);
    return updated;
  }

  async setPrimaryPhoto(id: string, photoId: string): Promise<Vehicle> {
    const current = this.requireVehicle(id);
    this.requirePhoto(current, photoId);
    const photos = current.photos.map((p) => ({ ...p, isPrimary: p.id === photoId }));
    return this.save({ ...current, photos, updatedAt: nowIso() });
  }

  /** Uploads first, then swaps the reference and deletes the previous file. */
  private async replaceSingleFile(
    id: string,
    field: SingleFileField,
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
    const previous = current[field];
    const updated = this.save({ ...current, [field]: ref, updatedAt: nowIso() });
    if (previous) await this.files.remove(previous.id);
    return updated;
  }

  private async clearSingleFile(id: string, field: SingleFileField): Promise<Vehicle> {
    const current = this.requireVehicle(id);
    const previous = current[field];
    const updated = this.save({ ...current, [field]: null, updatedAt: nowIso() });
    if (previous) await this.files.remove(previous.id);
    return updated;
  }

  private save(updated: VehicleRow): Vehicle {
    this.db.write((t) => {
      t.vehicles = t.vehicles.map((v) => (v.id === updated.id ? updated : v));
    });
    return toVehicle(updated, this.db.read());
  }

  private assertPhotoRoom(vehicle: VehicleRow): void {
    if (vehicle.photos.length >= MAX_VEHICLE_PHOTOS) {
      throw new PhotoLimitError(vehicle.id, MAX_VEHICLE_PHOTOS);
    }
  }

  private requirePhoto(vehicle: VehicleRow, photoId: string): VehiclePhoto {
    const photo = vehicle.photos.find((p) => p.id === photoId);
    if (!photo) throw new NotFoundError('VehiclePhoto', photoId);
    return photo;
  }

  private requireVehicle(id: string): VehicleRow {
    const vehicle = this.db.read().vehicles.find((v) => v.id === id);
    if (!vehicle) throw new NotFoundError('Vehicle', id);
    return vehicle;
  }

  private assertModelExists(modelId: string): void {
    if (!this.db.read().vehicleModels.some((m) => m.id === modelId)) {
      throw new NotFoundError('VehicleModel', modelId);
    }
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
