import { z } from 'zod';
import {
  buildCompatibleParts,
  compatibilityYearsProblem,
  normalizeCode,
  type CompatiblePart,
  type Part,
  type PartCompatibility,
  type PartFile,
  type PartFileKind,
} from '@/domain';
import {
  NotFoundError,
  RuleError,
  type AddCompatibilityBatchInput,
  type AddCompatibilityBatchResult,
  type CreatePartInput,
  type PartRepository,
  type UpdatePartInput,
  type UploadFile,
  type UploadOptions,
} from '../types';
import { loose, type DataClient } from './client';
import { translateError } from './error-translator';
import { byText, partColumns, toPart, toPartCompatibility, toPartFile, toStock } from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';
import { objectName, type SupabaseFileStorage } from './supabase-file-storage';

const byCode = (a: Part, b: Part) => byText(a.internalCode, b.internalCode);
const vehicleRow = z.object({
  id: z.string(),
  model_id: z.string(),
  year: z.number().int().nullable(),
});
const priceRow = z.object({ part_id: z.string(), list_price: z.coerce.number().nullable() });
const idRow = z.object({ id: z.string() });
const partIdRow = z.object({ part_id: z.string() });

/**
 * Parts catalog: public.parts, part_files (bucket folder parts/{part_id}/) and
 * part_compatibility. A part still used by purchases, movements or work orders cannot be deleted
 * (23503 → RuleError in_use): the screen offers to deactivate it.
 */
export class SupabasePartRepository implements PartRepository {
  constructor(
    private readonly getClient: () => Promise<DataClient>,
    private readonly files: SupabaseFileStorage,
  ) {}

  private async db() {
    return loose(await this.getClient());
  }

  async list(): Promise<Part[]> {
    const db = await this.db();
    return rowsOf(await db.from('parts').select('*'))
      .map(toPart)
      .sort(byCode);
  }

  async getById(id: string): Promise<Part | null> {
    const db = await this.db();
    const row = maybeRow(await db.from('parts').select('*').eq('id', id).maybeSingle());
    return row ? toPart(row) : null;
  }

  async isCodeTaken(internalCode: string, excludePartId?: string): Promise<boolean> {
    const db = await this.db();
    let query = db.from('parts').select('id').eq('internal_code', normalizeCode(internalCode));
    if (excludePartId) query = query.neq('id', excludePartId);
    return rowsOf(await query.limit(1)).length > 0;
  }

  async create(input: CreatePartInput): Promise<Part> {
    const db = await this.db();
    const result = await db
      .from('parts')
      .insert(partColumns({ ...input, internalCode: normalizeCode(input.internalCode) }))
      .select('*');
    return toPart(rowsOf(result, { capability: 'parts.create' })[0]);
  }

  async update(id: string, input: UpdatePartInput): Promise<Part> {
    const client = await this.getClient();
    const columns = partColumns({
      ...input,
      ...(input.internalCode !== undefined && { internalCode: normalizeCode(input.internalCode) }),
    });
    const result = await loose(client).from('parts').update(columns).eq('id', id).select('*');
    return toPart(await changedRow(client, result, this.where(id, 'parts.edit')));
  }

  /** Files go with the part (cascade) and are queued: drain the part's folder. */
  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client).from('parts').delete().eq('id', id).select('id');
    await changedRow(client, result, this.where(id, 'parts.delete'));
    await this.files.drainDeletions(`parts/${id}/`);
  }

  async listFiles(partId: string): Promise<PartFile[]> {
    const db = await this.db();
    return rowsOf(await db.from('part_files').select('*').eq('part_id', partId))
      .map(toPartFile)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async addFile(
    partId: string,
    file: UploadFile,
    kind: PartFileKind,
    options?: UploadOptions,
  ): Promise<PartFile> {
    const ref = await this.files.upload(`parts/${partId}/${objectName(file.name)}`, file, options);
    const db = await this.db();
    const result = await db
      .from('part_files')
      .insert({
        part_id: partId,
        kind,
        storage_path: ref.id,
        file_name: ref.fileName,
        mime_type: ref.mimeType,
        size_bytes: ref.sizeBytes,
      })
      .select('*');
    if (result.error) {
      await this.files.removeUploaded(ref.id);
      throw translateError(result.error, {
        entity: 'Part',
        id: partId,
        capability: 'files.upload',
      });
    }
    return toPartFile(rowsOf(result)[0]);
  }

  async setFileKind(fileId: string, kind: PartFileKind): Promise<PartFile> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('part_files')
      .update({ kind })
      .eq('id', fileId)
      .select('*');
    return toPartFile(
      await changedRow(client, result, {
        table: 'part_files',
        id: fileId,
        entity: 'PartFile',
        capability: 'files.upload',
      }),
    );
  }

  async removeFile(fileId: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('part_files')
      .delete()
      .eq('id', fileId)
      .select('id, part_id');
    const row = await changedRow(client, result, {
      table: 'part_files',
      id: fileId,
      entity: 'PartFile',
      capability: 'files.delete',
    });
    await this.files.drainDeletions(`parts/${String(row.part_id)}/`);
  }

  async listCompatibility(partId: string): Promise<PartCompatibility[]> {
    const db = await this.db();
    return rowsOf(await db.from('part_compatibility').select('*').eq('part_id', partId)).map(
      toPartCompatibility,
    );
  }

  async listAllCompatibility(): Promise<PartCompatibility[]> {
    const db = await this.db();
    return rowsOf(await db.from('part_compatibility').select('*')).map(toPartCompatibility);
  }

  /** Upsert on (part_id, vehicle_model_id): insert needs parts.create, update parts.edit. */
  async setCompatibility(input: PartCompatibility): Promise<PartCompatibility> {
    const db = await this.db();
    const result = await db
      .from('part_compatibility')
      .upsert(
        {
          part_id: input.partId,
          vehicle_model_id: input.vehicleModelId,
          year_from: input.yearFrom,
          year_to: input.yearTo,
        },
        { onConflict: 'part_id,vehicle_model_id' },
      )
      .select('*');
    const rows = rowsOf(result, { entity: 'Part', id: input.partId, capability: 'parts.edit' });
    if (rows.length === 0) {
      throw translateError({ code: '42501', message: 'not_authorized', details: 'parts.edit' });
    }
    return toPartCompatibility(rows[0]);
  }

  async removeCompatibility(partId: string, vehicleModelId: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('part_compatibility')
      .delete()
      .eq('part_id', partId)
      .eq('vehicle_model_id', vehicleModelId)
      .select('part_id');
    if (result.error) throw translateError(result.error, { capability: 'parts.delete' });
    if ((result.data ?? []).length === 0) {
      const exists = await loose(client)
        .from('part_compatibility')
        .select('part_id')
        .eq('part_id', partId)
        .eq('vehicle_model_id', vehicleModelId)
        .maybeSingle();
      throw translateError(
        exists.data
          ? { code: '42501', message: 'not_authorized', details: 'parts.delete' }
          : { code: 'PGRST116', message: 'not found' },
        { entity: 'PartCompatibility', id: `${partId}/${vehicleModelId}` },
      );
    }
  }

  /**
   * Four grouped reads: the vehicle, the compatibility rows of its model, and then (in parallel)
   * those parts, their stock (inventory_stock) and their list prices (supplier_parts). The rule
   * is the same pure function as in the sample layer.
   */
  async listCompatibleForVehicle(vehicleId: string): Promise<CompatiblePart[]> {
    const db = await this.db();
    const vehicleRaw = maybeRow(
      await db.from('vehicles').select('id, model_id, year').eq('id', vehicleId).maybeSingle(),
    );
    if (!vehicleRaw) throw new NotFoundError('Vehicle', vehicleId);
    const vehicle = vehicleRow.parse(vehicleRaw);
    const compatibility = rowsOf(
      await db.from('part_compatibility').select('*').eq('vehicle_model_id', vehicle.model_id),
    ).map(toPartCompatibility);
    const ids = [...new Set(compatibility.map((c) => c.partId))];
    if (ids.length === 0) return [];
    const [parts, stock, prices] = await Promise.all([
      db.from('parts').select('*').in('id', ids),
      db.from('inventory_stock').select('*').in('part_id', ids),
      db.from('supplier_parts').select('part_id, list_price').in('part_id', ids),
    ]);
    return buildCompatibleParts({
      vehicle: { modelId: vehicle.model_id, year: vehicle.year },
      compatibility,
      parts: rowsOf(parts).map(toPart),
      stock: rowsOf(stock).map(toStock),
      supplierParts: rowsOf(prices).map((raw) => {
        const r = priceRow.parse(raw);
        return { partId: r.part_id, listPrice: r.list_price };
      }),
    });
  }

  /**
   * Checks first (same errors as the sample layer), then one insert of the missing rows with
   * on conflict do nothing (a row added meanwhile is skipped, never an error). Insert is
   * parts.create in the database.
   */
  async addCompatibilityBatch(
    input: AddCompatibilityBatchInput,
  ): Promise<AddCompatibilityBatchResult> {
    const partIds = [...new Set(input.partIds)];
    if (partIds.length === 0) throw new RuleError('invalid_value', 'part_ids');
    if (compatibilityYearsProblem(input.yearFrom, input.yearTo)) {
      throw new RuleError('invalid_value', 'part_compatibility_years');
    }
    const db = await this.db();
    const [model, parts, existing] = await Promise.all([
      db.from('vehicle_models').select('id').eq('id', input.vehicleModelId).maybeSingle(),
      db.from('parts').select('id').in('id', partIds),
      db
        .from('part_compatibility')
        .select('part_id')
        .eq('vehicle_model_id', input.vehicleModelId)
        .in('part_id', partIds),
    ]);
    if (!maybeRow(model)) throw new NotFoundError('VehicleModel', input.vehicleModelId);
    const found = new Set(rowsOf(parts).map((r) => idRow.parse(r).id));
    const missing = partIds.find((id) => !found.has(id));
    if (missing) throw new NotFoundError('Part', missing);
    const already = new Set(rowsOf(existing).map((r) => partIdRow.parse(r).part_id));
    const rows = partIds
      .filter((id) => !already.has(id))
      .map((partId) => ({
        part_id: partId,
        vehicle_model_id: input.vehicleModelId,
        year_from: input.yearFrom,
        year_to: input.yearTo,
      }));
    if (rows.length === 0) return { added: 0, skipped: partIds.length };
    const result = await db
      .from('part_compatibility')
      .upsert(rows, { onConflict: 'part_id,vehicle_model_id', ignoreDuplicates: true })
      .select('part_id');
    const added = rowsOf(result, { capability: 'parts.edit' }).length;
    return { added, skipped: partIds.length - added };
  }

  private where(id: string, capability: 'parts.edit' | 'parts.delete') {
    return { table: 'parts', id, entity: 'Part', capability };
  }
}
