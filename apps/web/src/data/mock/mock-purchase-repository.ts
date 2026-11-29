import type {
  InventoryMovement,
  InventoryStock,
  IsoDate,
  PartLastPrice,
  PurchaseFileKind,
  PurchaseOrder,
  PurchaseOrderFile,
  PurchaseOrderItem,
  PurchaseOrderTotal,
} from '@/domain';
import { todayIso } from '@/lib/calendar';
import {
  ForbiddenError,
  NotFoundError,
  RuleError,
  type CreatePurchaseItemInput,
  type CreatePurchaseOrderInput,
  type FileStorage,
  type InventoryRepository,
  type PurchaseRepository,
  type UpdatePurchaseItemInput,
  type UpdatePurchaseOrderInput,
  type UploadFile,
  type UploadOptions,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Purchase orders with the same rules and error codes as purchase_orders_guard,
 * receive_purchase_order and the item policies (process 3). `currentUserId` is the signed-in
 * account (created_by); `can` answers capabilities the guard checks inside a transition
 * (purchases.cancel), like assert_capability does in the database.
 */
export class MockPurchaseRepository implements PurchaseRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly files: FileStorage,
    private readonly currentUserId: () => Promise<string>,
    private readonly can: (capability: string) => Promise<boolean> = async () => true,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<PurchaseOrder[]> {
    return clone([...this.db.read().purchaseOrders].sort((a, b) => b.number - a.number));
  }

  async getById(id: string): Promise<PurchaseOrder | null> {
    const row = this.db.read().purchaseOrders.find((o) => o.id === id);
    return row ? clone(row) : null;
  }

  async listTotals(): Promise<PurchaseOrderTotal[]> {
    const { purchaseOrders, purchaseOrderItems } = this.db.read();
    return purchaseOrders.map((o) => {
      const items = purchaseOrderItems.filter((i) => i.purchaseOrderId === o.id);
      return {
        purchaseOrderId: o.id,
        itemsCount: items.length,
        total: round2(items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0)),
      };
    });
  }

  async create(input: CreatePurchaseOrderInput): Promise<PurchaseOrder> {
    this.assertReferences(input);
    const tables = this.db.read();
    const now = nowIso();
    const order: PurchaseOrder = {
      ...input,
      notes: input.notes?.trim() || null,
      id: newId('po'),
      number: Math.max(0, ...tables.purchaseOrders.map((o) => o.number)) + 1,
      diagnosisId: null,
      status: 'draft',
      orderedOn: null,
      receivedOn: null,
      invoiceNumber: null,
      invoiceDate: null,
      createdBy: await this.currentUserId(),
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.purchaseOrders.push(order);
    });
    return clone(order);
  }

  async update(id: string, input: UpdatePurchaseOrderInput): Promise<PurchaseOrder> {
    const current = this.require(id);
    if (current.status !== 'draft') throw new RuleError('order_not_editable');
    this.assertReferences(input);
    return this.save({
      ...current,
      ...input,
      ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
    });
  }

  async send(id: string, orderedOn: IsoDate): Promise<PurchaseOrder> {
    const current = this.require(id);
    if (current.status !== 'draft') throw new RuleError('order_not_editable');
    if (!orderedOn) throw new RuleError('ordered_on_required');
    if (!this.db.read().purchaseOrderItems.some((i) => i.purchaseOrderId === id)) {
      throw new RuleError('order_without_items');
    }
    return this.save({ ...current, status: 'sent', orderedOn });
  }

  async cancel(id: string, reason: string): Promise<PurchaseOrder> {
    const current = this.require(id);
    if (current.status !== 'draft' && current.status !== 'sent') {
      throw new RuleError('order_not_editable');
    }
    if (!(await this.can('purchases.cancel'))) throw new ForbiddenError('purchases.cancel');
    if (!reason.trim()) throw new RuleError('cancel_reason_required');
    const note = `Motivo de anulación: ${reason.trim()}`;
    return this.save({
      ...current,
      status: 'cancelled',
      notes: current.notes ? `${current.notes}\n${note}` : note,
    });
  }

  async remove(id: string): Promise<void> {
    const current = this.require(id);
    if (current.status !== 'draft' && current.status !== 'cancelled') {
      // RLS: the delete policy only matches draft or cancelled orders.
      throw new ForbiddenError('purchases.delete');
    }
    const fileIds = this.db
      .read()
      .purchaseOrderFiles.filter((f) => f.purchaseOrderId === id)
      .map((f) => f.file.id);
    this.db.write((t) => {
      t.purchaseOrders = t.purchaseOrders.filter((o) => o.id !== id);
      t.purchaseOrderItems = t.purchaseOrderItems.filter((i) => i.purchaseOrderId !== id);
      t.purchaseOrderFiles = t.purchaseOrderFiles.filter((f) => f.purchaseOrderId !== id);
    });
    await Promise.all(fileIds.map((f) => this.files.remove(f)));
  }

  /** Same order of checks as receive_purchase_order; all movements or none. */
  async receive(id: string, invoiceNumber: string, invoiceDate: IsoDate | null): Promise<number> {
    const tables = this.db.read();
    const order = tables.purchaseOrders.find((o) => o.id === id);
    if (!order || order.status !== 'sent') throw new RuleError('order_not_sent');
    const items = tables.purchaseOrderItems.filter((i) => i.purchaseOrderId === id);
    if (items.length === 0) throw new RuleError('order_without_items');
    const invoice = invoiceNumber.trim();
    if (!invoice) throw new RuleError('invoice_number_required');
    const duplicate = tables.purchaseOrders.some(
      (o) =>
        o.id !== id &&
        o.supplierId === order.supplierId &&
        o.status === 'received' &&
        o.invoiceNumber?.trim().toLowerCase() === invoice.toLowerCase(),
    );
    if (duplicate) throw new RuleError('duplicate_invoice');
    const userId = await this.currentUserId();
    const today = todayIso(this.now());
    const now = nowIso();
    this.db.write((t) => {
      for (const item of items) {
        t.inventoryMovements.push({
          id: newId('mov'),
          partId: item.partId,
          quantityDelta: item.quantity,
          kind: 'purchase',
          purchaseOrderItemId: item.id,
          workOrderItemId: null,
          reason: null,
          movedOn: today,
          createdBy: userId,
          createdAt: now,
        });
      }
      t.purchaseOrders = t.purchaseOrders.map((o) =>
        o.id === id
          ? {
              ...o,
              status: 'received',
              receivedOn: today,
              invoiceNumber: invoice,
              invoiceDate,
              updatedAt: now,
            }
          : o,
      );
    });
    return items.length;
  }

  async listItems(purchaseOrderId?: string): Promise<PurchaseOrderItem[]> {
    return clone(
      this.db
        .read()
        .purchaseOrderItems.filter(
          (i) => !purchaseOrderId || i.purchaseOrderId === purchaseOrderId,
        ),
    );
  }

  async addItem(input: CreatePurchaseItemInput): Promise<PurchaseOrderItem> {
    this.requireDraft(input.purchaseOrderId);
    const tables = this.db.read();
    if (!tables.parts.some((p) => p.id === input.partId)) {
      throw new NotFoundError('Part', input.partId);
    }
    this.assertAmounts(input);
    if (
      tables.purchaseOrderItems.some(
        (i) => i.purchaseOrderId === input.purchaseOrderId && i.partId === input.partId,
      )
    ) {
      throw new RuleError('duplicate', input.partId);
    }
    const now = nowIso();
    const item: PurchaseOrderItem = {
      ...input,
      quantity: round2(input.quantity),
      unitPrice: round2(input.unitPrice),
      id: newId('poi'),
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.purchaseOrderItems.push(item);
    });
    return clone(item);
  }

  async updateItem(id: string, input: UpdatePurchaseItemInput): Promise<PurchaseOrderItem> {
    const current = this.requireItem(id);
    this.requireDraft(current.purchaseOrderId);
    this.assertAmounts(input);
    const updated = { ...current, ...input, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.purchaseOrderItems = t.purchaseOrderItems.map((i) => (i.id === id ? updated : i));
    });
    return clone(updated);
  }

  async removeItem(id: string): Promise<void> {
    const current = this.requireItem(id);
    this.requireDraft(current.purchaseOrderId);
    this.db.write((t) => {
      t.purchaseOrderItems = t.purchaseOrderItems.filter((i) => i.id !== id);
    });
  }

  async listFiles(purchaseOrderId: string): Promise<PurchaseOrderFile[]> {
    return clone(
      this.db.read().purchaseOrderFiles.filter((f) => f.purchaseOrderId === purchaseOrderId),
    );
  }

  async addFile(
    purchaseOrderId: string,
    file: UploadFile,
    kind: PurchaseFileKind,
    options?: UploadOptions,
  ): Promise<PurchaseOrderFile> {
    this.require(purchaseOrderId);
    const ref = await this.files.put(file, options);
    if (!this.db.read().purchaseOrders.some((o) => o.id === purchaseOrderId)) {
      await this.files.remove(ref.id);
      throw new NotFoundError('PurchaseOrder', purchaseOrderId);
    }
    const row: PurchaseOrderFile = {
      id: newId('pof'),
      purchaseOrderId,
      kind,
      file: ref,
      createdAt: nowIso(),
    };
    this.db.write((t) => {
      t.purchaseOrderFiles.push(row);
    });
    return clone(row);
  }

  async removeFile(fileId: string): Promise<void> {
    const current = this.db.read().purchaseOrderFiles.find((f) => f.id === fileId);
    if (!current) throw new NotFoundError('PurchaseOrderFile', fileId);
    this.db.write((t) => {
      t.purchaseOrderFiles = t.purchaseOrderFiles.filter((f) => f.id !== fileId);
    });
    await this.files.remove(current.file.id);
  }

  private save(order: PurchaseOrder): PurchaseOrder {
    const updated = { ...order, updatedAt: nowIso() };
    this.db.write((t) => {
      t.purchaseOrders = t.purchaseOrders.map((o) => (o.id === order.id ? updated : o));
    });
    return clone(updated);
  }

  private require(id: string): PurchaseOrder {
    const row = this.db.read().purchaseOrders.find((o) => o.id === id);
    if (!row) throw new NotFoundError('PurchaseOrder', id);
    return row;
  }

  /** The item policies only match items of a draft: otherwise the change is refused. */
  private requireDraft(orderId: string): void {
    if (this.require(orderId).status !== 'draft') throw new RuleError('order_not_editable');
  }

  private requireItem(id: string): PurchaseOrderItem {
    const row = this.db.read().purchaseOrderItems.find((i) => i.id === id);
    if (!row) throw new NotFoundError('PurchaseOrderItem', id);
    return row;
  }

  private assertAmounts(input: UpdatePurchaseItemInput): void {
    if (input.quantity !== undefined && !(input.quantity > 0)) {
      throw new RuleError('invalid_value', 'quantity');
    }
    if (input.unitPrice !== undefined && !(input.unitPrice >= 0)) {
      throw new RuleError('invalid_value', 'unit_price');
    }
  }

  private assertReferences(input: UpdatePurchaseOrderInput): void {
    const t = this.db.read();
    if (input.supplierId !== undefined && !t.suppliers.some((s) => s.id === input.supplierId)) {
      throw new NotFoundError('Supplier', input.supplierId);
    }
    if (input.buyerId !== undefined && !t.employees.some((e) => e.id === input.buyerId)) {
      throw new NotFoundError('Employee', input.buyerId);
    }
    if (input.vehicleId && !t.vehicles.some((v) => v.id === input.vehicleId)) {
      throw new NotFoundError('Vehicle', input.vehicleId);
    }
  }
}

/** Inventory ledger (append-only) and its views, with adjust_inventory's rules (process 5). */
export class MockInventoryRepository implements InventoryRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly currentUserId: () => Promise<string>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listStock(): Promise<InventoryStock[]> {
    const { parts, inventoryMovements } = this.db.read();
    return parts.map((p) => {
      const stock = round2(
        inventoryMovements
          .filter((m) => m.partId === p.id)
          .reduce((sum, m) => sum + m.quantityDelta, 0),
      );
      return { partId: p.id, stock, minStock: p.minStock, belowMin: stock < p.minStock };
    });
  }

  async listMovements(partId?: string): Promise<InventoryMovement[]> {
    return clone(
      this.db
        .read()
        .inventoryMovements.filter((m) => !partId || m.partId === partId)
        .sort(
          (a, b) => b.movedOn.localeCompare(a.movedOn) || b.createdAt.localeCompare(a.createdAt),
        ),
    );
  }

  async lastPurchasePrices(): Promise<PartLastPrice[]> {
    const { purchaseOrders, purchaseOrderItems } = this.db.read();
    const received = new Map(
      purchaseOrders.filter((o) => o.status === 'received').map((o) => [o.id, o]),
    );
    const latest = new Map<string, PartLastPrice & { number: number }>();
    for (const item of purchaseOrderItems) {
      const order = received.get(item.purchaseOrderId);
      if (!order) continue;
      const prev = latest.get(item.partId);
      const newer =
        !prev ||
        (order.receivedOn ?? '') > (prev.receivedOn ?? '') ||
        ((order.receivedOn ?? '') === (prev.receivedOn ?? '') && order.number > prev.number);
      if (newer) {
        latest.set(item.partId, {
          partId: item.partId,
          unitPrice: item.unitPrice,
          receivedOn: order.receivedOn,
          number: order.number,
        });
      }
    }
    return [...latest.values()].map(({ partId, unitPrice, receivedOn }) => ({
      partId,
      unitPrice,
      receivedOn,
    }));
  }

  async adjust(partId: string, quantityDelta: number, reason: string): Promise<InventoryMovement> {
    const tables = this.db.read();
    if (!tables.parts.some((p) => p.id === partId && p.isActive)) {
      throw new RuleError('invalid_part');
    }
    if (!quantityDelta) throw new RuleError('invalid_quantity');
    if (reason.trim().length < 5) throw new RuleError('reason_required');
    const stock = tables.inventoryMovements
      .filter((m) => m.partId === partId)
      .reduce((sum, m) => sum + m.quantityDelta, 0);
    if (round2(stock + quantityDelta) < 0) throw new RuleError('negative_stock', String(stock));
    const movement: InventoryMovement = {
      id: newId('mov'),
      partId,
      quantityDelta: round2(quantityDelta),
      kind: 'adjustment',
      purchaseOrderItemId: null,
      workOrderItemId: null,
      reason: reason.trim(),
      movedOn: todayIso(this.now()),
      createdBy: await this.currentUserId(),
      createdAt: nowIso(),
    };
    this.db.write((t) => {
      t.inventoryMovements.push(movement);
    });
    return clone(movement);
  }
}
