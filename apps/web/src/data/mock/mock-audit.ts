import type { AuditEntry, MaintenanceTypePart } from '@/domain';
import {
  ForbiddenError,
  NotFoundError,
  RuleError,
  type AuditRepository,
  type MaintenanceTypePartRepository,
} from '../types';
import { clone, newId, nowIso, type MockDatabase, type MockTables } from './mock-database';

type Row = { id: string } & Record<string, unknown>;

/**
 * What the database triggers audit (migration 20261127210000_audit_log), by demo table:
 * the table name shown, and the watched fields of an update (empty: every field but timestamps).
 * Inventory movements are only inserted.
 */
const AUDITED: Array<{ key: keyof MockTables; table: string; watched: string[] }> = [
  {
    key: 'vehicles',
    table: 'vehicles',
    watched: ['status', 'fleetId', 'plate', 'internalCode', 'modelId', 'vin'],
  },
  { key: 'vehicleDrivers', table: 'vehicle_drivers', watched: [] },
  { key: 'employees', table: 'employees', watched: [] },
  { key: 'suppliers', table: 'suppliers', watched: [] },
  { key: 'purchaseOrders', table: 'purchase_orders', watched: ['status'] },
  { key: 'workOrders', table: 'work_orders', watched: ['status'] },
  { key: 'diagnoses', table: 'diagnoses', watched: ['status'] },
  { key: 'inventoryMovements', table: 'inventory_movements', watched: [] },
];

const IGNORED = new Set(['createdAt', 'updatedAt']);

function rowsOf(tables: MockTables, key: keyof MockTables): Row[] {
  const value = tables[key];
  return Array.isArray(value) ? (value as unknown as Row[]) : [];
}

/** The audit entries of one write: compares the tables before and after it. */
export function auditChanges(
  before: MockTables,
  after: MockTables,
  changedBy: string | null,
): AuditEntry[] {
  const entries: AuditEntry[] = [];
  const changedAt = nowIso();
  const add = (
    table: string,
    recordId: string,
    action: AuditEntry['action'],
    details: Record<string, unknown>,
  ) =>
    entries.push({
      id: newId('aud'),
      tableName: table,
      recordId,
      action,
      changedBy,
      changedAt,
      details,
    });

  for (const { key, table, watched } of AUDITED) {
    const old = new Map(rowsOf(before, key).map((r) => [r.id, r]));
    const now = new Map(rowsOf(after, key).map((r) => [r.id, r]));
    for (const [id, row] of now) {
      const prev = old.get(id);
      if (!prev) {
        add(table, id, 'insert', { after: row });
        continue;
      }
      if (prev === row || key === 'inventoryMovements') continue;
      const changedBefore: Record<string, unknown> = {};
      const changedAfter: Record<string, unknown> = {};
      for (const field of Object.keys(row)) {
        if (IGNORED.has(field)) continue;
        if (watched.length > 0 && !watched.includes(field)) continue;
        if (JSON.stringify(prev[field]) !== JSON.stringify(row[field])) {
          changedBefore[field] = prev[field];
          changedAfter[field] = row[field];
        }
      }
      if (Object.keys(changedAfter).length > 0) {
        add(table, id, 'update', { before: changedBefore, after: changedAfter });
      }
    }
    if (key === 'inventoryMovements') continue;
    for (const [id, row] of old) {
      if (!now.has(id)) add(table, id, 'delete', { before: row });
    }
  }
  return entries;
}

/** The audit log of the demo layer, newest first. */
export class MockAuditRepository implements AuditRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly can: (capability: string) => Promise<boolean> = async () => true,
  ) {}

  async list(filter: { tableName?: string; recordId?: string } = {}): Promise<AuditEntry[]> {
    // Same rule as the Supabase adapter: no audit.read, no list (decision 203).
    if (!(await this.can('audit.read'))) throw new ForbiddenError('audit.read');
    return clone(
      this.db
        .read()
        .auditLog.filter(
          (e) =>
            (!filter.tableName || e.tableName === filter.tableName) &&
            (!filter.recordId || e.recordId === filter.recordId),
        )
        .sort((a, b) => b.changedAt.localeCompare(a.changedAt)),
    );
  }
}

/** Suggested parts of maintenance types (maintenance_type_parts). */
export class MockMaintenanceTypePartRepository implements MaintenanceTypePartRepository {
  constructor(private readonly db: MockDatabase) {}

  async list(maintenanceTypeId?: string): Promise<MaintenanceTypePart[]> {
    return clone(
      this.db
        .read()
        .maintenanceTypeParts.filter(
          (p) => !maintenanceTypeId || p.maintenanceTypeId === maintenanceTypeId,
        ),
    );
  }

  async set(
    maintenanceTypeId: string,
    partId: string,
    quantity: number,
  ): Promise<MaintenanceTypePart> {
    const t = this.db.read();
    if (!t.maintenanceTypes.some((m) => m.id === maintenanceTypeId)) {
      throw new NotFoundError('MaintenanceType', maintenanceTypeId);
    }
    const existing = t.maintenanceTypeParts.find(
      (p) => p.maintenanceTypeId === maintenanceTypeId && p.partId === partId,
    );
    if (!existing && !t.parts.some((p) => p.id === partId && p.isActive)) {
      throw new RuleError('invalid_part');
    }
    if (!(quantity > 0)) throw new RuleError('invalid_value', 'quantity');
    const now = nowIso();
    const row: MaintenanceTypePart = existing
      ? { ...existing, quantity: Math.round(quantity * 100) / 100, updatedAt: now }
      : {
          maintenanceTypeId,
          partId,
          quantity: Math.round(quantity * 100) / 100,
          createdAt: now,
          updatedAt: now,
        };
    this.db.write((draft) => {
      draft.maintenanceTypeParts = existing
        ? draft.maintenanceTypeParts.map((p) =>
            p.maintenanceTypeId === maintenanceTypeId && p.partId === partId ? row : p,
          )
        : [...draft.maintenanceTypeParts, row];
    });
    return clone(row);
  }

  async remove(maintenanceTypeId: string, partId: string): Promise<void> {
    this.db.write((draft) => {
      draft.maintenanceTypeParts = draft.maintenanceTypeParts.filter(
        (p) => !(p.maintenanceTypeId === maintenanceTypeId && p.partId === partId),
      );
    });
  }
}
