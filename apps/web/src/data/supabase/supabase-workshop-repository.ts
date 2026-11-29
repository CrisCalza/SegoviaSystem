import { z } from 'zod';
import {
  DIAGNOSIS_STATUSES,
  WORK_ORDER_STATUSES,
  type ApproveDiagnosisResult,
  type AuditEntry,
  type MaintenanceTypePart,
  type Diagnosis,
  type DiagnosisItem,
  type VehiclePartHistoryRow,
  type WorkOrder,
  type WorkOrderItem,
  type WorkOrderTotal,
} from '@/domain';
import type {
  CreateDiagnosisInput,
  CreateWorkItemInput,
  CreateWorkOrderInput,
  DiagnosisRepository,
  UpdateDiagnosisInput,
  UpdateWorkItemInput,
  UpdateWorkOrderInput,
  WorkOrderRepository,
  AuditRepository,
  MaintenanceTypePartRepository,
} from '../types';
import type { Capability } from '@/domain';
import { ForbiddenError } from '../errors';
import { loose, type DataClient } from './client';
import { translateError } from './error-translator';
import { changedRow, maybeRow, rowsOf } from './rows';

// Rows of the phase D tables and views (validated: they are not in database.ts until db:types).
const id = z.string();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.coerce.number();
const timestamps = { created_at: z.string(), updated_at: z.string() };

const diagnosisRow = z.object({
  id,
  vehicle_id: id,
  reported_by: id,
  diagnosed_on: isoDate,
  mileage_km: z.coerce.number().nullable(),
  findings: z.string(),
  status: z.enum(DIAGNOSIS_STATUSES),
  notes: z.string().nullable(),
  ...timestamps,
});
export function toDiagnosis(raw: unknown): Diagnosis {
  const r = diagnosisRow.parse(raw);
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    reportedBy: r.reported_by,
    diagnosedOn: r.diagnosed_on,
    mileageKm: r.mileage_km,
    findings: r.findings,
    status: r.status,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const diagnosisItemRow = z.object({
  diagnosis_id: id,
  part_id: id,
  quantity: money,
  ...timestamps,
});
export function toDiagnosisItem(raw: unknown): DiagnosisItem {
  const r = diagnosisItemRow.parse(raw);
  return {
    diagnosisId: r.diagnosis_id,
    partId: r.part_id,
    quantity: r.quantity,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const workOrderRow = z.object({
  id,
  number: z.coerce.number(),
  vehicle_id: id,
  mechanic_id: id,
  diagnosis_id: id.nullable(),
  maintenance_id: id.nullable(),
  status: z.enum(WORK_ORDER_STATUSES),
  opened_on: isoDate,
  closed_on: isoDate.nullable(),
  mileage_km: z.coerce.number().nullable(),
  description: z.string().nullable(),
  notes: z.string().nullable(),
  created_by: id,
  ...timestamps,
});
export function toWorkOrder(raw: unknown): WorkOrder {
  const r = workOrderRow.parse(raw);
  return {
    id: r.id,
    number: r.number,
    vehicleId: r.vehicle_id,
    mechanicId: r.mechanic_id,
    diagnosisId: r.diagnosis_id,
    maintenanceId: r.maintenance_id,
    status: r.status,
    openedOn: r.opened_on,
    closedOn: r.closed_on,
    mileageKm: r.mileage_km,
    description: r.description,
    notes: r.notes,
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const workItemRow = z.object({
  id,
  work_order_id: id,
  part_id: id,
  quantity: money,
  unit_cost: money,
  ...timestamps,
});
export function toWorkItem(raw: unknown): WorkOrderItem {
  const r = workItemRow.parse(raw);
  return {
    id: r.id,
    workOrderId: r.work_order_id,
    partId: r.part_id,
    quantity: r.quantity,
    unitCost: r.unit_cost,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const totalRow = z.object({
  work_order_id: id,
  items_count: z.coerce.number(),
  total_cost: money,
});
const historyRow = z.object({
  vehicle_id: id,
  part_id: id,
  work_order_id: id,
  work_order_number: z.coerce.number(),
  quantity: money,
  unit_cost: money,
  closed_on: isoDate.nullable(),
});
const shortage = z.object({ part_id: id, missing: money });
const approveResult = z.object({
  work_order_id: id,
  purchase_order_id: id.nullable(),
  purchase_order_ids: z.array(id),
  shortages: z.array(shortage),
  shortages_without_supplier: z.array(shortage),
});
export function toApproveResult(raw: unknown): ApproveDiagnosisResult {
  const r = approveResult.parse(raw);
  const plain = (s: z.infer<typeof shortage>) => ({ partId: s.part_id, missing: s.missing });
  return {
    workOrderId: r.work_order_id,
    purchaseOrderId: r.purchase_order_id,
    purchaseOrderIds: r.purchase_order_ids,
    shortages: r.shortages.map(plain),
    shortagesWithoutSupplier: r.shortages_without_supplier.map(plain),
  };
}

const typePartRow = z.object({
  maintenance_type_id: id,
  part_id: id,
  quantity: money,
  ...timestamps,
});
function toTypePart(raw: unknown): MaintenanceTypePart {
  const r = typePartRow.parse(raw);
  return {
    maintenanceTypeId: r.maintenance_type_id,
    partId: r.part_id,
    quantity: r.quantity,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const auditRow = z.object({
  id,
  table_name: z.string(),
  record_id: id,
  action: z.enum(['insert', 'update', 'delete']),
  changed_by: id.nullable(),
  changed_at: z.string(),
  details: z.record(z.string(), z.unknown()).nullable(),
});
function toAuditEntry(raw: unknown): AuditEntry {
  const r = auditRow.parse(raw);
  return {
    id: r.id,
    tableName: r.table_name,
    recordId: r.record_id,
    action: r.action,
    changedBy: r.changed_by,
    changedAt: r.changed_at,
    details: r.details ?? {},
  };
}

const definedOnly = (row: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
const trimmed = (value: string | null | undefined) =>
  value === undefined ? undefined : value?.trim() || null;

function diagnosisColumns(input: UpdateDiagnosisInput): Record<string, unknown> {
  return definedOnly({
    vehicle_id: input.vehicleId,
    reported_by: input.reportedBy,
    diagnosed_on: input.diagnosedOn,
    mileage_km: input.mileageKm,
    findings: input.findings?.trim(),
    notes: trimmed(input.notes),
  });
}

function addNote(notes: string | null | undefined, line: string): string {
  return notes ? `${notes}\n${line}` : line;
}

/**
 * Diagnoses (process 1). Editing and rejecting are plain updates checked by diagnoses_guard;
 * approving is approve_diagnosis (one transaction).
 */
export class SupabaseDiagnosisRepository implements DiagnosisRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  private async db() {
    return loose(await this.getClient());
  }

  async list(): Promise<Diagnosis[]> {
    const db = await this.db();
    return rowsOf(await db.from('diagnoses').select('*'))
      .map(toDiagnosis)
      .sort(
        (a, b) =>
          b.diagnosedOn.localeCompare(a.diagnosedOn) || b.createdAt.localeCompare(a.createdAt),
      );
  }

  async getById(id: string): Promise<Diagnosis | null> {
    const db = await this.db();
    const row = maybeRow(await db.from('diagnoses').select('*').eq('id', id).maybeSingle());
    return row ? toDiagnosis(row) : null;
  }

  async create(input: CreateDiagnosisInput): Promise<Diagnosis> {
    const db = await this.db();
    const result = await db
      .from('diagnoses')
      .insert({ ...diagnosisColumns(input), status: 'open' })
      .select('*');
    return toDiagnosis(rowsOf(result, { capability: 'diagnoses.create' })[0]);
  }

  async update(id: string, input: UpdateDiagnosisInput): Promise<Diagnosis> {
    return this.write(id, diagnosisColumns(input), 'diagnoses.edit');
  }

  async reject(id: string, reason: string): Promise<Diagnosis> {
    // The guard counts new characters in the notes, and the "Motivo de rechazo: " prefix alone
    // has more than 5: the reason itself is checked here, like in the demo layer (decision 202).
    if (reason.trim().length < 5) {
      throw translateError({ code: 'P0001', message: 'reject_reason_required' });
    }
    const current = await this.getById(id);
    const notes = reason.trim()
      ? addNote(current?.notes, `Motivo de rechazo: ${reason.trim()}`)
      : (current?.notes ?? null);
    return this.write(id, { status: 'rejected', notes }, 'diagnoses.approve');
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client).from('diagnoses').delete().eq('id', id).select('id');
    await changedRow(client, result, {
      table: 'diagnoses',
      id,
      entity: 'Diagnosis',
      capability: 'diagnoses.delete',
    });
  }

  async listItems(diagnosisId?: string): Promise<DiagnosisItem[]> {
    const db = await this.db();
    let query = db.from('diagnosis_items').select('*');
    if (diagnosisId) query = query.eq('diagnosis_id', diagnosisId);
    return rowsOf(await query).map(toDiagnosisItem);
  }

  async setItem(diagnosisId: string, partId: string, quantity: number): Promise<DiagnosisItem> {
    const db = await this.db();
    const result = await db
      .from('diagnosis_items')
      .upsert(
        { diagnosis_id: diagnosisId, part_id: partId, quantity },
        { onConflict: 'diagnosis_id,part_id' },
      )
      .select('*');
    if (result.error?.code === '42501' || (!result.error && (result.data ?? []).length === 0)) {
      throw await this.itemRefusal(diagnosisId);
    }
    return toDiagnosisItem(rowsOf(result, { capability: 'diagnoses.edit' })[0]);
  }

  async removeItem(diagnosisId: string, partId: string): Promise<void> {
    const db = await this.db();
    const result = await db
      .from('diagnosis_items')
      .delete()
      .eq('diagnosis_id', diagnosisId)
      .eq('part_id', partId)
      .select('part_id');
    if (rowsOf(result, { capability: 'diagnoses.edit' }).length === 0) {
      throw await this.itemRefusal(diagnosisId);
    }
  }

  async approve(id: string, mechanicId: string): Promise<ApproveDiagnosisResult> {
    const db = await this.db();
    const { data, error } = await db.rpc('approve_diagnosis', {
      p_diagnosis_id: id,
      p_mechanic_id: mechanicId,
    });
    if (error) throw translateError(error, { id, capability: 'diagnoses.approve' });
    return toApproveResult(data);
  }

  private async write(
    id: string,
    columns: Record<string, unknown>,
    capability: Capability,
  ): Promise<Diagnosis> {
    const client = await this.getClient();
    const result = await loose(client).from('diagnoses').update(columns).eq('id', id).select('*');
    if (!result.error && (result.data ?? []).length === 0) {
      // RLS only lets open diagnoses be updated.
      const current = await this.getById(id);
      if (current && current.status !== 'open') {
        throw translateError({ code: 'P0001', message: 'diagnosis_not_editable' });
      }
    }
    return toDiagnosis(
      await changedRow(client, result, { table: 'diagnoses', id, entity: 'Diagnosis', capability }),
    );
  }

  private async itemRefusal(diagnosisId: string): Promise<Error> {
    const current = await this.getById(diagnosisId);
    if (current && current.status !== 'open') {
      return translateError({ code: 'P0001', message: 'diagnosis_not_editable' });
    }
    return translateError({ code: '42501', message: 'not_authorized', details: 'diagnoses.edit' });
  }
}

/**
 * Work orders (process 4). Editing, starting and cancelling are plain updates checked by
 * work_orders_guard; closing is close_work_order (one transaction).
 */
export class SupabaseWorkOrderRepository implements WorkOrderRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  private async db() {
    return loose(await this.getClient());
  }

  async list(): Promise<WorkOrder[]> {
    const db = await this.db();
    return rowsOf(await db.from('work_orders').select('*'))
      .map(toWorkOrder)
      .sort((a, b) => b.number - a.number);
  }

  async getById(id: string): Promise<WorkOrder | null> {
    const db = await this.db();
    const row = maybeRow(await db.from('work_orders').select('*').eq('id', id).maybeSingle());
    return row ? toWorkOrder(row) : null;
  }

  async listTotals(): Promise<WorkOrderTotal[]> {
    const db = await this.db();
    return rowsOf(await db.from('work_order_totals').select('*')).map((raw) => {
      const r = totalRow.parse(raw);
      return { workOrderId: r.work_order_id, itemsCount: r.items_count, totalCost: r.total_cost };
    });
  }

  async create(input: CreateWorkOrderInput): Promise<WorkOrder> {
    const db = await this.db();
    const result = await db
      .from('work_orders')
      .insert({
        vehicle_id: input.vehicleId,
        mechanic_id: input.mechanicId,
        description: trimmed(input.description),
        notes: trimmed(input.notes),
        status: 'open',
      })
      .select('*');
    return toWorkOrder(rowsOf(result, { capability: 'workorders.create' })[0]);
  }

  async update(id: string, input: UpdateWorkOrderInput): Promise<WorkOrder> {
    return this.write(
      id,
      definedOnly({
        mechanic_id: input.mechanicId,
        description: trimmed(input.description),
        notes: trimmed(input.notes),
      }),
      'workorders.edit',
    );
  }

  async start(id: string): Promise<WorkOrder> {
    return this.write(id, { status: 'in_progress' }, 'workorders.edit');
  }

  async cancel(id: string, reason: string): Promise<WorkOrder> {
    const current = await this.getById(id);
    const notes = reason.trim()
      ? addNote(current?.notes, `Motivo de anulación: ${reason.trim()}`)
      : (current?.notes ?? null);
    return this.write(id, { status: 'cancelled', notes }, 'workorders.cancel');
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client).from('work_orders').delete().eq('id', id).select('id');
    await changedRow(client, result, {
      table: 'work_orders',
      id,
      entity: 'WorkOrder',
      capability: 'workorders.delete',
    });
  }

  async close(id: string, mileageKm: number, notes: string | null): Promise<void> {
    const db = await this.db();
    const { error } = await db.rpc('close_work_order', {
      p_work_order_id: id,
      p_mileage_km: mileageKm,
      p_notes: notes,
    });
    if (error) throw translateError(error, { id, capability: 'workorders.close' });
  }

  async listItems(workOrderId?: string): Promise<WorkOrderItem[]> {
    const db = await this.db();
    let query = db.from('work_order_items').select('*');
    if (workOrderId) query = query.eq('work_order_id', workOrderId);
    return rowsOf(await query).map(toWorkItem);
  }

  async addItem(input: CreateWorkItemInput): Promise<WorkOrderItem> {
    const db = await this.db();
    const result = await db
      .from('work_order_items')
      .insert(
        definedOnly({
          work_order_id: input.workOrderId,
          part_id: input.partId,
          quantity: input.quantity,
          // Without a cost the trigger takes the last received purchase price.
          unit_cost: input.unitCost,
        }),
      )
      .select('*');
    if (result.error?.code === '42501') throw await this.itemRefusal(input.workOrderId);
    return toWorkItem(rowsOf(result, { capability: 'workorders.edit' })[0]);
  }

  async updateItem(id: string, input: UpdateWorkItemInput): Promise<WorkOrderItem> {
    const db = await this.db();
    const result = await db
      .from('work_order_items')
      .update(definedOnly({ quantity: input.quantity, unit_cost: input.unitCost }))
      .eq('id', id)
      .select('*');
    const row = rowsOf(result, { capability: 'workorders.edit' })[0];
    if (!row) throw await this.itemZeroRows(id);
    return toWorkItem(row);
  }

  async removeItem(id: string): Promise<void> {
    const db = await this.db();
    const result = await db.from('work_order_items').delete().eq('id', id).select('id');
    if (rowsOf(result, { capability: 'workorders.edit' }).length === 0) {
      throw await this.itemZeroRows(id);
    }
  }

  async createForMaintenance(
    maintenanceId: string,
    mechanicId: string,
  ): Promise<ApproveDiagnosisResult> {
    const db = await this.db();
    const { data, error } = await db.rpc('create_work_order_for_maintenance', {
      p_maintenance_id: maintenanceId,
      p_mechanic_id: mechanicId,
    });
    if (error) {
      throw translateError(error, { id: maintenanceId, capability: 'workorders.create' });
    }
    return toApproveResult(data);
  }

  async partHistory(vehicleId: string): Promise<VehiclePartHistoryRow[]> {
    const db = await this.db();
    return rowsOf(await db.from('vehicle_part_history').select('*').eq('vehicle_id', vehicleId))
      .map((raw) => {
        const r = historyRow.parse(raw);
        return {
          vehicleId: r.vehicle_id,
          partId: r.part_id,
          workOrderId: r.work_order_id,
          workOrderNumber: r.work_order_number,
          quantity: r.quantity,
          unitCost: r.unit_cost,
          closedOn: r.closed_on,
        };
      })
      .sort((a, b) => (b.closedOn ?? '').localeCompare(a.closedOn ?? ''));
  }

  private async write(
    id: string,
    columns: Record<string, unknown>,
    capability: Capability,
  ): Promise<WorkOrder> {
    const client = await this.getClient();
    const result = await loose(client).from('work_orders').update(columns).eq('id', id).select('*');
    if (!result.error && (result.data ?? []).length === 0) {
      // RLS only lets open or in-progress orders be updated.
      const current = await this.getById(id);
      if (current && (current.status === 'closed' || current.status === 'cancelled')) {
        throw translateError({ code: 'P0001', message: 'order_not_editable' });
      }
    }
    return toWorkOrder(
      await changedRow(client, result, {
        table: 'work_orders',
        id,
        entity: 'WorkOrder',
        capability,
      }),
    );
  }

  private async itemRefusal(workOrderId: string): Promise<Error> {
    const order = await this.getById(workOrderId);
    if (order && (order.status === 'closed' || order.status === 'cancelled')) {
      return translateError({ code: 'P0001', message: 'order_not_editable' });
    }
    return translateError({ code: '42501', message: 'not_authorized', details: 'workorders.edit' });
  }

  private async itemZeroRows(itemId: string): Promise<Error> {
    const db = await this.db();
    const item = maybeRow(
      await db.from('work_order_items').select('work_order_id').eq('id', itemId).maybeSingle(),
    );
    if (!item) {
      return translateError(
        { code: 'PGRST116', message: 'not found' },
        { entity: 'WorkOrderItem', id: itemId },
      );
    }
    return this.itemRefusal(String((item as Record<string, unknown>).work_order_id));
  }
}

/** Suggested parts of maintenance types (maintenance_type_parts, catalogs.manage writes). */
export class SupabaseMaintenanceTypePartRepository implements MaintenanceTypePartRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  private async db() {
    return loose(await this.getClient());
  }

  async list(maintenanceTypeId?: string): Promise<MaintenanceTypePart[]> {
    const db = await this.db();
    let query = db.from('maintenance_type_parts').select('*');
    if (maintenanceTypeId) query = query.eq('maintenance_type_id', maintenanceTypeId);
    return rowsOf(await query).map(toTypePart);
  }

  async set(
    maintenanceTypeId: string,
    partId: string,
    quantity: number,
  ): Promise<MaintenanceTypePart> {
    const db = await this.db();
    const result = await db
      .from('maintenance_type_parts')
      .upsert(
        { maintenance_type_id: maintenanceTypeId, part_id: partId, quantity },
        { onConflict: 'maintenance_type_id,part_id' },
      )
      .select('*');
    const row = rowsOf(result, { capability: 'catalogs.manage' })[0];
    if (!row) {
      throw translateError({
        code: '42501',
        message: 'not_authorized',
        details: 'catalogs.manage',
      });
    }
    return toTypePart(row);
  }

  async remove(maintenanceTypeId: string, partId: string): Promise<void> {
    const db = await this.db();
    const result = await db
      .from('maintenance_type_parts')
      .delete()
      .eq('maintenance_type_id', maintenanceTypeId)
      .eq('part_id', partId)
      .select('part_id');
    rowsOf(result, { capability: 'catalogs.manage' });
  }
}

/** The audit log (audit.read), newest first; at most the last 500 entries. */
export class SupabaseAuditRepository implements AuditRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  async list(filter: { tableName?: string; recordId?: string } = {}): Promise<AuditEntry[]> {
    const db = loose(await this.getClient());
    // RLS answers zero rows to whoever lacks audit.read: ask first, so the screen never shows
    // "no entries" for a missing permission (decision 203).
    const capabilities = await db.rpc('my_capabilities');
    if (capabilities.error) throw translateError(capabilities.error);
    const granted = z.array(z.string()).parse(capabilities.data ?? []);
    if (!granted.includes('audit.read')) throw new ForbiddenError('audit.read');
    let query = db.from('audit_log').select('*');
    if (filter.tableName) query = query.eq('table_name', filter.tableName);
    if (filter.recordId) query = query.eq('record_id', filter.recordId);
    return rowsOf(await query.order('changed_at', { ascending: false }).limit(500)).map(
      toAuditEntry,
    );
  }
}
