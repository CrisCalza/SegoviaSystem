import { normalizeCode, type StoredFileRef, type Vehicle } from '@/domain';
import { NotFoundError } from '../errors';
import type {
  CreateVehicleInput,
  UpdateVehicleInput,
  UploadFile,
  UploadOptions,
  VehicleRepository,
} from '../types';
import type { TablesUpdate } from '@/types/database';
import type { DataClient } from './client';
import { translateError } from './error-translator';
import { byText, toVehicle, VEHICLE_SELECT, vehicleColumns } from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';
import { vehicleFilePath, type SupabaseFileStorage } from './supabase-file-storage';

const byInternalCode = (a: Vehicle, b: Vehicle) => byText(a.internalCode, b.internalCode);

type SingleFile = 'circulation_card' | 'plate_image';

function singleFileColumns(
  prefix: SingleFile,
  ref: StoredFileRef | null,
): TablesUpdate<'vehicles'> {
  if (prefix === 'circulation_card') {
    return {
      circulation_card_path: ref?.id ?? null,
      circulation_card_file_name: ref?.fileName ?? null,
      circulation_card_mime_type: ref?.mimeType ?? null,
      circulation_card_size_bytes: ref?.sizeBytes ?? null,
      circulation_card_uploaded_at: ref?.uploadedAt ?? null,
    };
  }
  return {
    plate_image_path: ref?.id ?? null,
    plate_image_file_name: ref?.fileName ?? null,
    plate_image_mime_type: ref?.mimeType ?? null,
    plate_image_size_bytes: ref?.sizeBytes ?? null,
    plate_image_uploaded_at: ref?.uploadedAt ?? null,
  };
}

/**
 * public.vehicles with brand and model (vehicle_models) and the truck photos (vehicle_photos).
 * Files: the object is uploaded first and recorded after; if recording fails, the uploaded
 * object is removed. Replacing or removing a file (or the vehicle) queues the old object in
 * storage_deletions (database triggers), and the adapter drains the vehicle's folder right after.
 *
 * Lists come whole and are filtered, sorted and paginated in the browser: fine up to a few
 * hundred vehicles (decisions.md, TODO: paginate in the server).
 */
export class SupabaseVehicleRepository implements VehicleRepository {
  constructor(
    private readonly getClient: () => Promise<DataClient>,
    private readonly files: SupabaseFileStorage,
  ) {}

  async listByFleet(fleetId: string): Promise<Vehicle[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('vehicles').select(VEHICLE_SELECT).eq('fleet_id', fleetId))
      .map(toVehicle)
      .sort(byInternalCode);
  }

  async listAll(): Promise<Vehicle[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('vehicles').select(VEHICLE_SELECT))
      .map(toVehicle)
      .sort(byInternalCode);
  }

  async getById(id: string): Promise<Vehicle | null> {
    const client = await this.getClient();
    const row = maybeRow(
      await client.from('vehicles').select(VEHICLE_SELECT).eq('id', id).maybeSingle(),
    );
    return row ? toVehicle(row) : null;
  }

  async moveToFleet(vehicleIds: string[], fleetId: string): Promise<void> {
    if (vehicleIds.length === 0) return;
    const client = await this.getClient();
    const found = rowsOf(await client.from('vehicles').select('id').in('id', vehicleIds));
    const missing = vehicleIds.find((id) => !found.some((r) => r.id === id));
    if (missing) throw new NotFoundError('Vehicle', missing);
    // One statement: every vehicle moves or none does.
    const result = await client
      .from('vehicles')
      .update({ fleet_id: fleetId })
      .in('id', vehicleIds)
      .select('id');
    if (result.error) {
      throw translateError(result.error, {
        entity: 'Fleet',
        id: fleetId,
        capability: 'vehicles.edit',
      });
    }
    if ((result.data ?? []).length !== vehicleIds.length) {
      throw translateError({ code: '42501', message: 'not_authorized', details: 'vehicles.edit' });
    }
  }

  async isPlateTaken(plate: string, excludeVehicleId?: string): Promise<boolean> {
    return this.isTaken('plate', plate, excludeVehicleId);
  }

  async isInternalCodeTaken(internalCode: string, excludeVehicleId?: string): Promise<boolean> {
    return this.isTaken('internal_code', internalCode, excludeVehicleId);
  }

  async create(input: CreateVehicleInput): Promise<Vehicle> {
    const client = await this.getClient();
    const columns = vehicleColumns(input);
    const result = await client
      .from('vehicles')
      .insert({
        ...columns,
        fleet_id: input.fleetId,
        internal_code: normalizeCode(input.internalCode),
        plate: normalizeCode(input.plate),
        model_id: input.modelId,
        year: input.year,
        type: input.type,
        fuel_type: input.fuelType,
      })
      .select(VEHICLE_SELECT);
    return toVehicle(rowsOf(result, { capability: 'vehicles.create' })[0]);
  }

  async update(id: string, input: UpdateVehicleInput): Promise<Vehicle> {
    const client = await this.getClient();
    const columns = vehicleColumns({
      ...input,
      ...(input.plate !== undefined && { plate: normalizeCode(input.plate) }),
      ...(input.internalCode !== undefined && { internalCode: normalizeCode(input.internalCode) }),
    });
    const result = await client
      .from('vehicles')
      .update(columns)
      .eq('id', id)
      .select(VEHICLE_SELECT);
    return toVehicle(await changedRow(client, result, this.where(id, 'vehicles.edit')));
  }

  /** The cascade removes photos, parts, maintenances and assignments; their files are queued. */
  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await client.from('vehicles').delete().eq('id', id).select('id');
    await changedRow(client, result, this.where(id, 'vehicles.delete'));
    await this.files.drainDeletions(`${id}/`);
  }

  async setCirculationCard(
    id: string,
    file: UploadFile,
    options?: UploadOptions,
  ): Promise<Vehicle> {
    return this.replaceSingleFile(id, 'circulation_card', 'circulation-card', file, options);
  }

  async removeCirculationCard(id: string): Promise<Vehicle> {
    return this.clearSingleFile(id, 'circulation_card');
  }

  async setPlateImage(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle> {
    return this.replaceSingleFile(id, 'plate_image', 'plate', file, options);
  }

  async removePlateImage(id: string): Promise<Vehicle> {
    return this.clearSingleFile(id, 'plate_image');
  }

  async addPhoto(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle> {
    const ref = await this.files.upload(vehicleFilePath(id, 'photos', file.name), file, options);
    const client = await this.getClient();
    const result = await client
      .from('vehicle_photos')
      .insert({
        vehicle_id: id,
        storage_path: ref.id,
        file_name: ref.fileName,
        mime_type: ref.mimeType,
        size_bytes: ref.sizeBytes,
      })
      .select('id');
    if (result.error) {
      await this.files.removeUploaded(ref.id);
      throw translateError(result.error, { entity: 'Vehicle', id, capability: 'files.upload' });
    }
    return this.require(id);
  }

  async removePhoto(id: string, photoId: string): Promise<Vehicle> {
    const client = await this.getClient();
    const { error } = await client.rpc('remove_vehicle_photo', { p_photo_id: photoId });
    if (error) throw translateError(error, { id: photoId, capability: 'files.delete' });
    await this.files.drainDeletions(`${id}/`);
    return this.require(id);
  }

  async setPrimaryPhoto(id: string, photoId: string): Promise<Vehicle> {
    const client = await this.getClient();
    const { error } = await client.rpc('set_primary_vehicle_photo', { p_photo_id: photoId });
    if (error) throw translateError(error, { id: photoId, capability: 'files.upload' });
    return this.require(id);
  }

  /** Upload, then point the vehicle to it; the old object is queued and drained. */
  private async replaceSingleFile(
    id: string,
    prefix: SingleFile,
    folder: 'circulation-card' | 'plate',
    file: UploadFile,
    options?: UploadOptions,
  ): Promise<Vehicle> {
    const ref = await this.files.upload(vehicleFilePath(id, folder, file.name), file, options);
    const client = await this.getClient();
    const result = await client
      .from('vehicles')
      .update(singleFileColumns(prefix, ref))
      .eq('id', id)
      .select(VEHICLE_SELECT);
    let vehicle: Vehicle;
    try {
      vehicle = toVehicle(await changedRow(client, result, this.where(id, 'files.upload')));
    } catch (error) {
      await this.files.removeUploaded(ref.id);
      throw error;
    }
    await this.files.drainDeletions(`${id}/`);
    return vehicle;
  }

  private async clearSingleFile(id: string, prefix: SingleFile): Promise<Vehicle> {
    const client = await this.getClient();
    const result = await client
      .from('vehicles')
      .update(singleFileColumns(prefix, null))
      .eq('id', id)
      .select(VEHICLE_SELECT);
    const vehicle = toVehicle(await changedRow(client, result, this.where(id, 'files.delete')));
    await this.files.drainDeletions(`${id}/`);
    return vehicle;
  }

  private async isTaken(
    column: 'plate' | 'internal_code',
    value: string,
    excludeVehicleId?: string,
  ): Promise<boolean> {
    const client = await this.getClient();
    let query = client.from('vehicles').select('id').eq(column, normalizeCode(value));
    if (excludeVehicleId) query = query.neq('id', excludeVehicleId);
    return rowsOf(await query.limit(1)).length > 0;
  }

  private async require(id: string): Promise<Vehicle> {
    const vehicle = await this.getById(id);
    if (!vehicle) throw new NotFoundError('Vehicle', id);
    return vehicle;
  }

  private where(
    id: string,
    capability: 'vehicles.edit' | 'vehicles.delete' | 'files.upload' | 'files.delete',
  ) {
    return { table: 'vehicles' as const, id, entity: 'Vehicle', capability };
  }
}
