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
  type FileStorage,
  type PartRepository,
  type UpdatePartInput,
  type UploadFile,
  type UploadOptions,
} from '../types';
import { clone, newId, nowIso, type MockDatabase, type MockTables } from './mock-database';

const byCode = (a: Part, b: Part) =>
  a.internalCode.localeCompare(b.internalCode, 'es', { numeric: true });

/**
 * Who still uses a part (RESTRICT foreign keys of later phases: purchases, inventory, work
 * orders, diagnoses). Phase B: nothing restricts; files, compatibility and supplier parts go
 * with it (cascade).
 */
export function partUsedBy(id: string, tables: Readonly<MockTables>): string | null {
  const extra = tables as Readonly<MockTables> & {
    purchaseOrderItems?: { partId: string }[];
    inventoryMovements?: { partId: string }[];
    workOrderItems?: { partId: string }[];
    diagnosisItems?: { partId: string }[];
    maintenanceTypeParts?: { partId: string }[];
  };
  for (const [table, rows] of [
    ['purchase_order_items', extra.purchaseOrderItems],
    ['inventory_movements', extra.inventoryMovements],
    ['work_order_items', extra.workOrderItems],
    ['diagnosis_items', extra.diagnosisItems],
  ] as const) {
    if (rows?.some((r) => r.partId === id)) return table;
  }
  return null;
}

/**
 * Parts catalog with the database rules: unique internal code (normalized), RESTRICT from the
 * documents that use a part (in_use), cascade of files, compatibility and supplier parts.
 * Capabilities are checked by withPermissions.
 */
export class MockPartRepository implements PartRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly files: FileStorage,
  ) {}

  async list(): Promise<Part[]> {
    return clone([...this.db.read().parts].sort(byCode));
  }

  async getById(id: string): Promise<Part | null> {
    const part = this.db.read().parts.find((p) => p.id === id);
    return part ? clone(part) : null;
  }

  async isCodeTaken(internalCode: string, excludePartId?: string): Promise<boolean> {
    const wanted = normalizeCode(internalCode);
    return this.db.read().parts.some((p) => p.id !== excludePartId && p.internalCode === wanted);
  }

  async create(input: CreatePartInput): Promise<Part> {
    this.assertReferences(input);
    const cleaned = this.clean(input);
    if (await this.isCodeTaken(cleaned.internalCode)) {
      throw new RuleError('duplicate', cleaned.internalCode);
    }
    const now = nowIso();
    const part: Part = { ...cleaned, id: newId('part'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.parts.push(part);
    });
    return clone(part);
  }

  async update(id: string, input: UpdatePartInput): Promise<Part> {
    const current = this.require(id);
    this.assertReferences(input);
    const cleaned = this.clean(input);
    if (cleaned.internalCode !== undefined && (await this.isCodeTaken(cleaned.internalCode, id))) {
      throw new RuleError('duplicate', cleaned.internalCode);
    }
    const updated: Part = { ...current, ...cleaned, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.parts = t.parts.map((p) => (p.id === id ? updated : p));
    });
    return clone(updated);
  }

  async remove(id: string): Promise<void> {
    this.require(id);
    const tables = this.db.read();
    const usedBy = partUsedBy(id, tables);
    if (usedBy) throw new RuleError('in_use', usedBy);
    const fileIds = tables.partFiles.filter((f) => f.partId === id).map((f) => f.file.id);
    this.db.write((t) => {
      t.parts = t.parts.filter((p) => p.id !== id);
      t.partFiles = t.partFiles.filter((f) => f.partId !== id);
      t.partCompatibility = t.partCompatibility.filter((c) => c.partId !== id);
      t.supplierParts = t.supplierParts.filter((s) => s.partId !== id);
    });
    await Promise.all(fileIds.map((fileId) => this.files.remove(fileId)));
  }

  async listFiles(partId: string): Promise<PartFile[]> {
    return clone(
      this.db
        .read()
        .partFiles.filter((f) => f.partId === partId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    );
  }

  async addFile(
    partId: string,
    file: UploadFile,
    kind: PartFileKind,
    options?: UploadOptions,
  ): Promise<PartFile> {
    this.require(partId);
    const ref = await this.files.put(file, options);
    // Re-read: the part may have been deleted during the upload.
    if (!this.db.read().parts.some((p) => p.id === partId)) {
      await this.files.remove(ref.id);
      throw new NotFoundError('Part', partId);
    }
    const created: PartFile = { id: newId('pfile'), partId, kind, file: ref, createdAt: nowIso() };
    this.db.write((t) => {
      t.partFiles.push(created);
    });
    return clone(created);
  }

  async setFileKind(fileId: string, kind: PartFileKind): Promise<PartFile> {
    const current = this.db.read().partFiles.find((f) => f.id === fileId);
    if (!current) throw new NotFoundError('PartFile', fileId);
    const updated = { ...current, kind };
    this.db.write((t) => {
      t.partFiles = t.partFiles.map((f) => (f.id === fileId ? updated : f));
    });
    return clone(updated);
  }

  async removeFile(fileId: string): Promise<void> {
    const current = this.db.read().partFiles.find((f) => f.id === fileId);
    if (!current) throw new NotFoundError('PartFile', fileId);
    this.db.write((t) => {
      t.partFiles = t.partFiles.filter((f) => f.id !== fileId);
    });
    await this.files.remove(current.file.id);
  }

  async listCompatibility(partId: string): Promise<PartCompatibility[]> {
    return clone(this.db.read().partCompatibility.filter((c) => c.partId === partId));
  }

  async listAllCompatibility(): Promise<PartCompatibility[]> {
    return clone(this.db.read().partCompatibility);
  }

  async setCompatibility(input: PartCompatibility): Promise<PartCompatibility> {
    this.require(input.partId);
    if (!this.db.read().vehicleModels.some((m) => m.id === input.vehicleModelId)) {
      throw new NotFoundError('VehicleModel', input.vehicleModelId);
    }
    if (input.yearFrom !== null && input.yearTo !== null && input.yearTo < input.yearFrom) {
      throw new RuleError('invalid_value', 'part_compatibility_years');
    }
    const row = { ...input };
    this.db.write((t) => {
      const rest = t.partCompatibility.filter(
        (c) => !(c.partId === input.partId && c.vehicleModelId === input.vehicleModelId),
      );
      t.partCompatibility = [...rest, row];
    });
    return clone(row);
  }

  async removeCompatibility(partId: string, vehicleModelId: string): Promise<void> {
    const exists = this.db
      .read()
      .partCompatibility.some((c) => c.partId === partId && c.vehicleModelId === vehicleModelId);
    if (!exists) throw new NotFoundError('PartCompatibility', `${partId}/${vehicleModelId}`);
    this.db.write((t) => {
      t.partCompatibility = t.partCompatibility.filter(
        (c) => !(c.partId === partId && c.vehicleModelId === vehicleModelId),
      );
    });
  }

  async listCompatibleForVehicle(vehicleId: string): Promise<CompatiblePart[]> {
    const t = this.db.read();
    const vehicle = t.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) throw new NotFoundError('Vehicle', vehicleId);
    const compatibility = t.partCompatibility.filter((c) => c.vehicleModelId === vehicle.modelId);
    const ids = new Set(compatibility.map((c) => c.partId));
    const totals = new Map<string, number>();
    for (const m of t.inventoryMovements) {
      if (ids.has(m.partId)) totals.set(m.partId, (totals.get(m.partId) ?? 0) + m.quantityDelta);
    }
    const parts = t.parts.filter((p) => ids.has(p.id));
    return clone(
      buildCompatibleParts({
        vehicle,
        compatibility,
        parts,
        stock: parts.map((p) => {
          const stock = Math.round((totals.get(p.id) ?? 0) * 100) / 100;
          return { partId: p.id, stock, minStock: p.minStock, belowMin: stock < p.minStock };
        }),
        supplierParts: t.supplierParts.filter((sp) => ids.has(sp.partId)),
      }),
    );
  }

  async addCompatibilityBatch(
    input: AddCompatibilityBatchInput,
  ): Promise<AddCompatibilityBatchResult> {
    const partIds = [...new Set(input.partIds)];
    if (partIds.length === 0) throw new RuleError('invalid_value', 'part_ids');
    if (compatibilityYearsProblem(input.yearFrom, input.yearTo)) {
      throw new RuleError('invalid_value', 'part_compatibility_years');
    }
    const t = this.db.read();
    if (!t.vehicleModels.some((m) => m.id === input.vehicleModelId)) {
      throw new NotFoundError('VehicleModel', input.vehicleModelId);
    }
    for (const id of partIds) this.require(id);
    const existing = new Set(
      t.partCompatibility
        .filter((c) => c.vehicleModelId === input.vehicleModelId)
        .map((c) => c.partId),
    );
    const rows: PartCompatibility[] = partIds
      .filter((id) => !existing.has(id))
      .map((partId) => ({
        partId,
        vehicleModelId: input.vehicleModelId,
        yearFrom: input.yearFrom,
        yearTo: input.yearTo,
      }));
    if (rows.length > 0) {
      this.db.write((tables) => {
        tables.partCompatibility = [...tables.partCompatibility, ...rows];
      });
    }
    return { added: rows.length, skipped: partIds.length - rows.length };
  }

  private require(id: string): Part {
    const part = this.db.read().parts.find((p) => p.id === id);
    if (!part) throw new NotFoundError('Part', id);
    return part;
  }

  private assertReferences(input: UpdatePartInput): void {
    const { partCategories, units } = this.db.read();
    if (input.categoryId !== undefined && !partCategories.some((c) => c.id === input.categoryId)) {
      throw new NotFoundError('PartCategory', input.categoryId);
    }
    if (input.unitId !== undefined && !units.some((u) => u.id === input.unitId)) {
      throw new NotFoundError('UnitOfMeasure', input.unitId);
    }
    if (input.minStock !== undefined && input.minStock < 0) {
      throw new RuleError('invalid_value', 'min_stock');
    }
  }

  private clean<T extends UpdatePartInput>(input: T): T {
    return {
      ...input,
      ...(input.internalCode !== undefined && { internalCode: normalizeCode(input.internalCode) }),
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.description !== undefined && { description: input.description?.trim() || null }),
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
    };
  }
}
