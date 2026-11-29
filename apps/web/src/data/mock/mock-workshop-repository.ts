import type {
  ApproveDiagnosisResult,
  Diagnosis,
  DiagnosisItem,
  InventoryMovement,
  Maintenance,
  PartShortage,
  PurchaseOrder,
  PurchaseOrderItem,
  VehiclePartHistoryRow,
  WorkOrder,
  WorkOrderItem,
  WorkOrderTotal,
} from '@/domain';
import { addMonths } from '@/features/maintenances/dates';
import { todayIso } from '@/lib/calendar';
import {
  ForbiddenError,
  MaintenanceNotScheduledError,
  NotFoundError,
  RuleError,
  type CreateDiagnosisInput,
  type CreateWorkItemInput,
  type CreateWorkOrderInput,
  type DiagnosisRepository,
  type UpdateDiagnosisInput,
  type UpdateWorkItemInput,
  type UpdateWorkOrderInput,
  type WorkOrderRepository,
} from '../types';
import { clone, newId, nowIso, type MockDatabase, type MockTables } from './mock-database';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Note the database guard and functions write when buying shortages automatically (decision 177). */
export const AUTO_BUYER_NOTE = 'Comprador asignado automáticamente: revisar y reasignar';

type Tables = Readonly<MockTables>;

function stockOf(t: Tables, partId: string): number {
  return round2(
    t.inventoryMovements
      .filter((m) => m.partId === partId)
      .reduce((sum, m) => sum + m.quantityDelta, 0),
  );
}

/** part_last_purchase_price for one part, or null. */
function lastPriceOf(t: Tables, partId: string): number | null {
  let best: { price: number; receivedOn: string; number: number } | null = null;
  for (const item of t.purchaseOrderItems) {
    if (item.partId !== partId) continue;
    const order = t.purchaseOrders.find((o) => o.id === item.purchaseOrderId);
    if (!order || order.status !== 'received') continue;
    const receivedOn = order.receivedOn ?? '';
    if (
      !best ||
      receivedOn > best.receivedOn ||
      (receivedOn === best.receivedOn && order.number > best.number)
    ) {
      best = { price: item.unitPrice, receivedOn, number: order.number };
    }
  }
  return best?.price ?? null;
}

function isActiveMechanic(t: Tables, employeeId: string): boolean {
  const employee = t.employees.find((e) => e.id === employeeId);
  const role = t.employeeRoles.find((r) => r.id === employee?.roleId);
  return Boolean(employee?.isActive && role?.code === 'mechanic');
}

function isActivePart(t: Tables, partId: string): boolean {
  return t.parts.some((p) => p.id === partId && p.isActive);
}

function addNote(notes: string | null, line: string): string {
  return notes ? `${notes}\n${line}` : line;
}

interface ShortageContext {
  userId: string;
  mechanicId: string;
  vehicleId: string;
  diagnosisId: string | null;
  maintenanceId: string | null;
  now: string;
}

/**
 * private.buy_shortages: what the work order items miss against the stock, bought as one draft
 * purchase per supplier (the active one with the lowest list price). The buyer is the employee
 * linked to the account, else the oldest active buyer, else the mechanic (decision 179).
 */
function planShortagePurchases(t: Tables, items: WorkOrderItem[], ctx: ShortageContext) {
  const shortages: Array<PartShortage & { supplierId: string | null; unitPrice: number }> = [];
  for (const item of [...items].sort((a, b) => a.partId.localeCompare(b.partId))) {
    const missing = round2(item.quantity - stockOf(t, item.partId));
    if (missing <= 0) continue;
    const best = t.supplierParts
      .filter((sp) => sp.partId === item.partId)
      .flatMap((sp) => {
        const supplier = t.suppliers.find((x) => x.id === sp.supplierId && x.isActive);
        return supplier ? [{ sp, supplier }] : [];
      })
      .sort(
        (a, b) =>
          (a.sp.listPrice ?? Infinity) - (b.sp.listPrice ?? Infinity) ||
          a.supplier.name.localeCompare(b.supplier.name) ||
          a.supplier.id.localeCompare(b.supplier.id),
      )[0];
    shortages.push({
      partId: item.partId,
      missing,
      supplierId: best?.sp.supplierId ?? null,
      unitPrice: lastPriceOf(t, item.partId) ?? best?.sp.listPrice ?? 0,
    });
  }
  const orders: PurchaseOrder[] = [];
  const orderItems: PurchaseOrderItem[] = [];
  const supplierIds = [
    ...new Set(shortages.flatMap((x) => (x.supplierId ? [x.supplierId] : []))),
  ].sort();
  if (supplierIds.length > 0) {
    const linked = t.employees.find((e) => e.profileId === ctx.userId && e.isActive);
    const buyerRole = t.employeeRoles.find((r) => r.code === 'buyer');
    const oldestBuyer = t.employees
      .filter((e) => e.isActive && e.roleId === buyerRole?.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))[0];
    const buyerId = linked?.id ?? oldestBuyer?.id ?? ctx.mechanicId;
    let number = Math.max(0, ...t.purchaseOrders.map((o) => o.number));
    for (const supplierId of supplierIds) {
      const order: PurchaseOrder = {
        id: newId('po'),
        number: ++number,
        supplierId,
        buyerId,
        vehicleId: ctx.vehicleId,
        maintenanceId: ctx.maintenanceId,
        diagnosisId: ctx.diagnosisId,
        status: 'draft',
        orderedOn: null,
        receivedOn: null,
        invoiceNumber: null,
        invoiceDate: null,
        notes: AUTO_BUYER_NOTE,
        createdBy: ctx.userId,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      };
      orders.push(order);
      for (const x of shortages.filter((y) => y.supplierId === supplierId)) {
        orderItems.push({
          id: newId('poi'),
          purchaseOrderId: order.id,
          partId: x.partId,
          quantity: x.missing,
          unitPrice: x.unitPrice,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        });
      }
    }
  }
  const plain = (x: PartShortage) => ({ partId: x.partId, missing: x.missing });
  return {
    orders,
    orderItems,
    result: (workOrderId: string): ApproveDiagnosisResult => ({
      workOrderId,
      purchaseOrderId: orders[0]?.id ?? null,
      purchaseOrderIds: orders.map((o) => o.id),
      shortages: shortages.map(plain),
      shortagesWithoutSupplier: shortages.filter((x) => !x.supplierId).map(plain),
    }),
  };
}

/**
 * Diagnoses with the same rules and error codes as diagnoses_guard, the item policies and
 * approve_diagnosis (process 1). `can` answers the capabilities checked inside a transition.
 */
export class MockDiagnosisRepository implements DiagnosisRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly currentUserId: () => Promise<string>,
    private readonly can: (capability: string) => Promise<boolean> = async () => true,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<Diagnosis[]> {
    return clone(
      [...this.db.read().diagnoses].sort(
        (a, b) =>
          b.diagnosedOn.localeCompare(a.diagnosedOn) || b.createdAt.localeCompare(a.createdAt),
      ),
    );
  }

  async getById(id: string): Promise<Diagnosis | null> {
    const row = this.db.read().diagnoses.find((d) => d.id === id);
    return row ? clone(row) : null;
  }

  async create(input: CreateDiagnosisInput): Promise<Diagnosis> {
    this.assertInput(input);
    const now = nowIso();
    const row: Diagnosis = {
      ...input,
      diagnosedOn: input.diagnosedOn || todayIso(this.now()),
      findings: input.findings.trim(),
      notes: input.notes?.trim() || null,
      id: newId('dx'),
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.diagnoses.push(row);
    });
    return clone(row);
  }

  async update(id: string, input: UpdateDiagnosisInput): Promise<Diagnosis> {
    const current = this.requireOpen(id);
    this.assertInput(input);
    return this.save({
      ...current,
      ...input,
      ...(input.findings !== undefined && { findings: input.findings.trim() }),
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
    });
  }

  /** Same order of checks as reject_diagnosis. */
  async reject(id: string, reason: string): Promise<Diagnosis> {
    if (!(await this.can('diagnoses.approve'))) throw new ForbiddenError('diagnoses.approve');
    const current = this.db.read().diagnoses.find((d) => d.id === id);
    if (!current || current.status !== 'open') throw new RuleError('diagnosis_not_open');
    if (reason.trim().length < 5) throw new RuleError('reject_reason_required');
    return this.save({
      ...current,
      status: 'rejected',
      notes: addNote(current.notes, `Motivo de rechazo: ${reason.trim()}`),
    });
  }

  async remove(id: string): Promise<void> {
    const current = this.require(id);
    if (current.status !== 'open' && current.status !== 'rejected') {
      // RLS: the delete policy only matches open or rejected diagnoses.
      throw new ForbiddenError('diagnoses.delete');
    }
    this.db.write((t) => {
      t.diagnoses = t.diagnoses.filter((d) => d.id !== id);
      t.diagnosisItems = t.diagnosisItems.filter((i) => i.diagnosisId !== id);
    });
  }

  async listItems(diagnosisId?: string): Promise<DiagnosisItem[]> {
    return clone(
      this.db.read().diagnosisItems.filter((i) => !diagnosisId || i.diagnosisId === diagnosisId),
    );
  }

  async setItem(diagnosisId: string, partId: string, quantity: number): Promise<DiagnosisItem> {
    this.requireOpen(diagnosisId);
    const tables = this.db.read();
    const existing = tables.diagnosisItems.find(
      (i) => i.diagnosisId === diagnosisId && i.partId === partId,
    );
    if (!existing && !isActivePart(tables, partId)) throw new RuleError('invalid_part');
    if (!(quantity > 0)) throw new RuleError('invalid_value', 'quantity');
    const now = nowIso();
    const row: DiagnosisItem = existing
      ? { ...existing, quantity: round2(quantity), updatedAt: now }
      : { diagnosisId, partId, quantity: round2(quantity), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.diagnosisItems = existing
        ? t.diagnosisItems.map((i) => (i === existing || sameItem(i, row) ? row : i))
        : [...t.diagnosisItems, row];
    });
    return clone(row);
  }

  async removeItem(diagnosisId: string, partId: string): Promise<void> {
    this.requireOpen(diagnosisId);
    this.db.write((t) => {
      t.diagnosisItems = t.diagnosisItems.filter(
        (i) => !(i.diagnosisId === diagnosisId && i.partId === partId),
      );
    });
  }

  /** Same order of checks and the same documents as approve_diagnosis; one write. */
  async approve(id: string, mechanicId: string): Promise<ApproveDiagnosisResult> {
    const t = this.db.read();
    const diagnosis = t.diagnoses.find((d) => d.id === id);
    if (!diagnosis || diagnosis.status !== 'open') throw new RuleError('diagnosis_not_open');
    const items = t.diagnosisItems.filter((i) => i.diagnosisId === id);
    if (items.length === 0) throw new RuleError('diagnosis_without_items');
    if (!isActiveMechanic(t, mechanicId)) throw new RuleError('invalid_mechanic');
    const vehicle = t.vehicles.find((v) => v.id === diagnosis.vehicleId);
    if (vehicle?.status === 'out_of_service') throw new RuleError('vehicle_out_of_service');

    const userId = await this.currentUserId();
    const today = todayIso(this.now());
    const now = nowIso();
    const workOrder: WorkOrder = {
      id: newId('wo'),
      number: Math.max(0, ...t.workOrders.map((w) => w.number)) + 1,
      vehicleId: diagnosis.vehicleId,
      mechanicId,
      diagnosisId: id,
      maintenanceId: null,
      status: 'open',
      openedOn: today,
      closedOn: null,
      mileageKm: null,
      description: diagnosis.findings,
      notes: null,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    const workItems: WorkOrderItem[] = items.map((i) => ({
      id: newId('woi'),
      workOrderId: workOrder.id,
      partId: i.partId,
      quantity: i.quantity,
      unitCost: lastPriceOf(t, i.partId) ?? 0,
      createdAt: now,
      updatedAt: now,
    }));

    const plan = planShortagePurchases(t, workItems, {
      userId,
      mechanicId,
      vehicleId: diagnosis.vehicleId,
      diagnosisId: id,
      maintenanceId: null,
      now,
    });

    this.db.write((draft) => {
      draft.workOrders.push(workOrder);
      draft.workOrderItems.push(...workItems);
      draft.purchaseOrders.push(...plan.orders);
      draft.purchaseOrderItems.push(...plan.orderItems);
      draft.diagnoses = draft.diagnoses.map((d) =>
        d.id === id ? { ...d, status: 'approved', updatedAt: now } : d,
      );
    });
    return plan.result(workOrder.id);
  }

  private save(row: Diagnosis): Diagnosis {
    const updated = { ...row, updatedAt: nowIso() };
    this.db.write((t) => {
      t.diagnoses = t.diagnoses.map((d) => (d.id === row.id ? updated : d));
    });
    return clone(updated);
  }

  private require(id: string): Diagnosis {
    const row = this.db.read().diagnoses.find((d) => d.id === id);
    if (!row) throw new NotFoundError('Diagnosis', id);
    return row;
  }

  /** The guard: an approved, rejected or closed diagnosis is never edited again. */
  private requireOpen(id: string): Diagnosis {
    const row = this.require(id);
    if (row.status !== 'open') throw new RuleError('diagnosis_not_editable');
    return row;
  }

  private assertInput(input: UpdateDiagnosisInput): void {
    const t = this.db.read();
    if (input.vehicleId !== undefined && !t.vehicles.some((v) => v.id === input.vehicleId)) {
      throw new NotFoundError('Vehicle', input.vehicleId);
    }
    if (input.reportedBy !== undefined && !t.employees.some((e) => e.id === input.reportedBy)) {
      throw new NotFoundError('Employee', input.reportedBy);
    }
    if (input.findings !== undefined && !input.findings.trim()) {
      throw new RuleError('invalid_value', 'findings');
    }
    if (input.mileageKm !== undefined && input.mileageKm !== null && input.mileageKm < 0) {
      throw new RuleError('invalid_value', 'mileage_km');
    }
  }
}

function sameItem(a: DiagnosisItem, b: DiagnosisItem): boolean {
  return a.diagnosisId === b.diagnosisId && a.partId === b.partId;
}

/**
 * Work orders with the same rules and error codes as work_orders_guard, the item policies and
 * close_work_order (process 4).
 */
export class MockWorkOrderRepository implements WorkOrderRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly currentUserId: () => Promise<string>,
    private readonly can: (capability: string) => Promise<boolean> = async () => true,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<WorkOrder[]> {
    return clone([...this.db.read().workOrders].sort((a, b) => b.number - a.number));
  }

  async getById(id: string): Promise<WorkOrder | null> {
    const row = this.db.read().workOrders.find((w) => w.id === id);
    return row ? clone(row) : null;
  }

  async listTotals(): Promise<WorkOrderTotal[]> {
    const { workOrders, workOrderItems } = this.db.read();
    return workOrders.map((w) => {
      const items = workOrderItems.filter((i) => i.workOrderId === w.id);
      return {
        workOrderId: w.id,
        itemsCount: items.length,
        totalCost: round2(items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0)),
      };
    });
  }

  async create(input: CreateWorkOrderInput): Promise<WorkOrder> {
    const t = this.db.read();
    const vehicle = t.vehicles.find((v) => v.id === input.vehicleId);
    if (!vehicle) throw new NotFoundError('Vehicle', input.vehicleId);
    if (!isActiveMechanic(t, input.mechanicId)) throw new RuleError('invalid_mechanic');
    if (vehicle.status === 'out_of_service') throw new RuleError('vehicle_out_of_service');
    const now = nowIso();
    const row: WorkOrder = {
      ...input,
      description: input.description?.trim() || null,
      notes: input.notes?.trim() || null,
      id: newId('wo'),
      number: Math.max(0, ...t.workOrders.map((w) => w.number)) + 1,
      diagnosisId: null,
      maintenanceId: null,
      status: 'open',
      openedOn: todayIso(this.now()),
      closedOn: null,
      mileageKm: null,
      createdBy: await this.currentUserId(),
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((draft) => {
      draft.workOrders.push(row);
    });
    return clone(row);
  }

  async update(id: string, input: UpdateWorkOrderInput): Promise<WorkOrder> {
    const current = this.requireEditable(id);
    if (
      input.mechanicId !== undefined &&
      input.mechanicId !== current.mechanicId &&
      !isActiveMechanic(this.db.read(), input.mechanicId)
    ) {
      throw new RuleError('invalid_mechanic');
    }
    return this.save({
      ...current,
      ...input,
      ...(input.description !== undefined && { description: input.description?.trim() || null }),
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
    });
  }

  async start(id: string): Promise<WorkOrder> {
    const current = this.requireEditable(id);
    if (current.status !== 'open') {
      throw new RuleError('invalid_status_change', `${current.status} -> in_progress`);
    }
    return this.save({ ...current, status: 'in_progress' });
  }

  async cancel(id: string, reason: string): Promise<WorkOrder> {
    const current = this.requireEditable(id);
    if (!(await this.can('workorders.cancel'))) throw new ForbiddenError('workorders.cancel');
    return this.save({
      ...current,
      status: 'cancelled',
      notes: reason.trim()
        ? addNote(current.notes, `Motivo de anulación: ${reason.trim()}`)
        : current.notes,
    });
  }

  async remove(id: string): Promise<void> {
    const current = this.require(id);
    if (current.status !== 'open' && current.status !== 'cancelled') {
      throw new ForbiddenError('workorders.delete');
    }
    this.db.write((t) => {
      t.workOrders = t.workOrders.filter((w) => w.id !== id);
      t.workOrderItems = t.workOrderItems.filter((i) => i.workOrderId !== id);
    });
  }

  /** Same order of checks and effects as close_work_order; one write. */
  async close(id: string, mileageKm: number, notes: string | null): Promise<void> {
    const t = this.db.read();
    const order = t.workOrders.find((w) => w.id === id);
    if (!order || (order.status !== 'open' && order.status !== 'in_progress')) {
      throw new RuleError('order_not_open');
    }
    const vehicle = t.vehicles.find((v) => v.id === order.vehicleId);
    const vehicleKm = vehicle?.mileageKm ?? 0;
    if (!Number.isFinite(mileageKm) || mileageKm < 0 || mileageKm < vehicleKm) {
      throw new RuleError('invalid_mileage', String(vehicleKm));
    }
    const items = t.workOrderItems.filter((i) => i.workOrderId === id);
    const missing = [...items]
      .sort((a, b) => a.partId.localeCompare(b.partId))
      .map((i) => ({ part_id: i.partId, missing: round2(i.quantity - stockOf(t, i.partId)) }))
      .filter((m) => m.missing > 0);
    if (missing.length > 0) throw new RuleError('insufficient_stock', JSON.stringify(missing));

    const userId = await this.currentUserId();
    const today = todayIso(this.now());
    const now = nowIso();
    const movements: InventoryMovement[] = items.map((i) => ({
      id: newId('mov'),
      partId: i.partId,
      quantityDelta: -i.quantity,
      kind: 'work',
      purchaseOrderItemId: null,
      workOrderItemId: i.id,
      reason: null,
      movedOn: today,
      createdBy: userId,
      createdAt: now,
    }));
    const cleanNotes = notes?.trim() || null;
    const total = round2(items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0));
    const maintenance = order.maintenanceId
      ? t.maintenances.find((m) => m.id === order.maintenanceId && m.status === 'scheduled')
      : undefined;
    const next: Maintenance | null =
      maintenance?.recurrence != null
        ? {
            ...maintenance,
            id: newId('mnt'),
            status: 'scheduled',
            scheduledOn: addMonths(today, maintenance.recurrence.every),
            notes: null,
            completedOn: null,
            mileageKm: null,
            costUsd: null,
            completionNotes: null,
            createdAt: now,
            updatedAt: now,
          }
        : null;

    this.db.write((draft) => {
      draft.inventoryMovements.push(...movements);
      draft.workOrders = draft.workOrders.map((w) =>
        w.id === id
          ? {
              ...w,
              status: 'closed',
              closedOn: today,
              mileageKm,
              notes: cleanNotes ?? w.notes,
              updatedAt: now,
            }
          : w,
      );
      if (mileageKm > vehicleKm) {
        draft.vehicles = draft.vehicles.map((v) =>
          v.id === order.vehicleId ? { ...v, mileageKm, updatedAt: now } : v,
        );
      }
      if (order.diagnosisId) {
        draft.diagnoses = draft.diagnoses.map((d) =>
          d.id === order.diagnosisId && d.status === 'approved'
            ? { ...d, status: 'closed', updatedAt: now }
            : d,
        );
      }
      if (maintenance) {
        draft.maintenances = draft.maintenances.map((m) =>
          m.id === maintenance.id
            ? {
                ...m,
                status: 'completed',
                completedOn: today,
                mileageKm,
                costUsd: total,
                completionNotes: cleanNotes,
                updatedAt: now,
              }
            : m,
        );
        if (next) draft.maintenances.push(next);
      }
    });
  }

  async listItems(workOrderId?: string): Promise<WorkOrderItem[]> {
    return clone(
      this.db.read().workOrderItems.filter((i) => !workOrderId || i.workOrderId === workOrderId),
    );
  }

  async addItem(input: CreateWorkItemInput): Promise<WorkOrderItem> {
    this.requireEditable(input.workOrderId);
    const t = this.db.read();
    if (!isActivePart(t, input.partId)) throw new RuleError('invalid_part');
    this.assertAmounts(input);
    if (
      t.workOrderItems.some((i) => i.workOrderId === input.workOrderId && i.partId === input.partId)
    ) {
      throw new RuleError('duplicate', input.partId);
    }
    const now = nowIso();
    const item: WorkOrderItem = {
      id: newId('woi'),
      workOrderId: input.workOrderId,
      partId: input.partId,
      quantity: round2(input.quantity),
      unitCost: round2(input.unitCost ?? lastPriceOf(t, input.partId) ?? 0),
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((draft) => {
      draft.workOrderItems.push(item);
    });
    return clone(item);
  }

  async updateItem(id: string, input: UpdateWorkItemInput): Promise<WorkOrderItem> {
    const current = this.requireItem(id);
    this.requireEditable(current.workOrderId);
    this.assertAmounts(input);
    const updated: WorkOrderItem = {
      ...current,
      ...(input.quantity !== undefined && { quantity: round2(input.quantity) }),
      ...(input.unitCost !== undefined && { unitCost: round2(input.unitCost) }),
      updatedAt: nowIso(),
    };
    this.db.write((t) => {
      t.workOrderItems = t.workOrderItems.map((i) => (i.id === id ? updated : i));
    });
    return clone(updated);
  }

  async removeItem(id: string): Promise<void> {
    const current = this.requireItem(id);
    this.requireEditable(current.workOrderId);
    this.db.write((t) => {
      t.workOrderItems = t.workOrderItems.filter((i) => i.id !== id);
    });
  }

  /** Same checks and documents as create_work_order_for_maintenance; one write. */
  async createForMaintenance(
    maintenanceId: string,
    mechanicId: string,
  ): Promise<ApproveDiagnosisResult> {
    const t = this.db.read();
    const maintenance = t.maintenances.find((m) => m.id === maintenanceId);
    if (!maintenance || maintenance.status !== 'scheduled') {
      throw new MaintenanceNotScheduledError(maintenanceId);
    }
    if (
      t.workOrders.some(
        (w) =>
          w.maintenanceId === maintenanceId && (w.status === 'open' || w.status === 'in_progress'),
      )
    ) {
      throw new RuleError('maintenance_already_has_order');
    }
    if (!isActiveMechanic(t, mechanicId)) throw new RuleError('invalid_mechanic');
    const vehicle = t.vehicles.find((v) => v.id === maintenance.vehicleId);
    if (vehicle?.status === 'out_of_service') throw new RuleError('vehicle_out_of_service');

    const userId = await this.currentUserId();
    const now = nowIso();
    const workOrder: WorkOrder = {
      id: newId('wo'),
      number: Math.max(0, ...t.workOrders.map((w) => w.number)) + 1,
      vehicleId: maintenance.vehicleId,
      mechanicId,
      diagnosisId: null,
      maintenanceId,
      status: 'open',
      openedOn: todayIso(this.now()),
      closedOn: null,
      mileageKm: null,
      description: maintenance.title,
      notes: null,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    const workItems: WorkOrderItem[] = t.maintenanceTypeParts
      .filter(
        (tp) =>
          maintenance.maintenanceTypeId !== null &&
          tp.maintenanceTypeId === maintenance.maintenanceTypeId &&
          isActivePart(t, tp.partId),
      )
      .map((tp) => ({
        id: newId('woi'),
        workOrderId: workOrder.id,
        partId: tp.partId,
        quantity: tp.quantity,
        unitCost: lastPriceOf(t, tp.partId) ?? 0,
        createdAt: now,
        updatedAt: now,
      }));
    const plan = planShortagePurchases(t, workItems, {
      userId,
      mechanicId,
      vehicleId: maintenance.vehicleId,
      diagnosisId: null,
      maintenanceId,
      now,
    });
    this.db.write((draft) => {
      draft.workOrders.push(workOrder);
      draft.workOrderItems.push(...workItems);
      draft.purchaseOrders.push(...plan.orders);
      draft.purchaseOrderItems.push(...plan.orderItems);
    });
    return plan.result(workOrder.id);
  }

  async partHistory(vehicleId: string): Promise<VehiclePartHistoryRow[]> {
    const { workOrders, workOrderItems } = this.db.read();
    return workOrders
      .filter((w) => w.vehicleId === vehicleId && w.status === 'closed')
      .flatMap((w) =>
        workOrderItems
          .filter((i) => i.workOrderId === w.id)
          .map((i) => ({
            vehicleId,
            partId: i.partId,
            workOrderId: w.id,
            workOrderNumber: w.number,
            quantity: i.quantity,
            unitCost: i.unitCost,
            closedOn: w.closedOn,
          })),
      )
      .sort((a, b) => (b.closedOn ?? '').localeCompare(a.closedOn ?? ''));
  }

  private save(row: WorkOrder): WorkOrder {
    const updated = { ...row, updatedAt: nowIso() };
    this.db.write((t) => {
      t.workOrders = t.workOrders.map((w) => (w.id === row.id ? updated : w));
    });
    return clone(updated);
  }

  private require(id: string): WorkOrder {
    const row = this.db.read().workOrders.find((w) => w.id === id);
    if (!row) throw new NotFoundError('WorkOrder', id);
    return row;
  }

  /** A closed or cancelled order (and its items) never changes. */
  private requireEditable(id: string): WorkOrder {
    const row = this.require(id);
    if (row.status !== 'open' && row.status !== 'in_progress') {
      throw new RuleError('order_not_editable');
    }
    return row;
  }

  private requireItem(id: string): WorkOrderItem {
    const row = this.db.read().workOrderItems.find((i) => i.id === id);
    if (!row) throw new NotFoundError('WorkOrderItem', id);
    return row;
  }

  private assertAmounts(input: UpdateWorkItemInput): void {
    if (input.quantity !== undefined && !(input.quantity > 0)) {
      throw new RuleError('invalid_value', 'quantity');
    }
    if (input.unitCost !== undefined && !(input.unitCost >= 0)) {
      throw new RuleError('invalid_value', 'unit_cost');
    }
  }
}
