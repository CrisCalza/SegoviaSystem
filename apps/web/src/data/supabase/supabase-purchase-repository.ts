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
import type {
  CreatePurchaseItemInput,
  CreatePurchaseOrderInput,
  InventoryRepository,
  PurchaseRepository,
  UpdatePurchaseItemInput,
  UpdatePurchaseOrderInput,
  UploadFile,
  UploadOptions,
} from '../types';
import { loose, type DataClient } from './client';
import { translateError } from './error-translator';
import {
  purchaseOrderColumns,
  toLastPrice,
  toMovement,
  toPurchaseFile,
  toPurchaseItem,
  toPurchaseOrder,
  toPurchaseTotal,
  toStock,
} from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';
import { objectName, type SupabaseFileStorage } from './supabase-file-storage';

/**
 * Purchase orders (process 3). Editing, sending and cancelling are plain updates checked by the
 * guard trigger purchase_orders_guard; receiving is receive_purchase_order (one transaction).
 */
export class SupabasePurchaseRepository implements PurchaseRepository {
  constructor(
    private readonly getClient: () => Promise<DataClient>,
    private readonly files: SupabaseFileStorage,
  ) {}

  private async db() {
    return loose(await this.getClient());
  }

  async list(): Promise<PurchaseOrder[]> {
    const db = await this.db();
    return rowsOf(await db.from('purchase_orders').select('*'))
      .map(toPurchaseOrder)
      .sort((a, b) => b.number - a.number);
  }

  async getById(id: string): Promise<PurchaseOrder | null> {
    const db = await this.db();
    const row = maybeRow(await db.from('purchase_orders').select('*').eq('id', id).maybeSingle());
    return row ? toPurchaseOrder(row) : null;
  }

  async listTotals(): Promise<PurchaseOrderTotal[]> {
    const db = await this.db();
    return rowsOf(await db.from('purchase_order_totals').select('*')).map(toPurchaseTotal);
  }

  async create(input: CreatePurchaseOrderInput): Promise<PurchaseOrder> {
    const db = await this.db();
    const result = await db
      .from('purchase_orders')
      .insert({ ...purchaseOrderColumns(input), status: 'draft' })
      .select('*');
    return toPurchaseOrder(rowsOf(result, { capability: 'purchases.create' })[0]);
  }

  async update(id: string, input: UpdatePurchaseOrderInput): Promise<PurchaseOrder> {
    return this.write(id, purchaseOrderColumns(input), 'purchases.edit');
  }

  async send(id: string, orderedOn: IsoDate): Promise<PurchaseOrder> {
    return this.write(id, { status: 'sent', ordered_on: orderedOn }, 'purchases.edit');
  }

  async cancel(id: string, reason: string): Promise<PurchaseOrder> {
    const current = await this.getById(id);
    const note = `Motivo de anulación: ${reason.trim()}`;
    const notes = reason.trim()
      ? current?.notes
        ? `${current.notes}\n${note}`
        : note
      : current?.notes;
    return this.write(id, { status: 'cancelled', notes: notes ?? null }, 'purchases.cancel');
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client).from('purchase_orders').delete().eq('id', id).select('id');
    await changedRow(client, result, {
      table: 'purchase_orders',
      id,
      entity: 'PurchaseOrder',
      capability: 'purchases.delete',
    });
    await this.files.drainDeletions(`purchases/${id}/`);
  }

  async receive(id: string, invoiceNumber: string, invoiceDate: IsoDate | null): Promise<number> {
    const db = await this.db();
    const { data, error } = await db.rpc('receive_purchase_order', {
      p_order_id: id,
      p_invoice_number: invoiceNumber,
      p_invoice_date: invoiceDate,
    });
    if (error) throw translateError(error, { id, capability: 'purchases.receive' });
    return Number(data ?? 0);
  }

  async listItems(purchaseOrderId?: string): Promise<PurchaseOrderItem[]> {
    const db = await this.db();
    let query = db.from('purchase_order_items').select('*');
    if (purchaseOrderId) query = query.eq('purchase_order_id', purchaseOrderId);
    return rowsOf(await query).map(toPurchaseItem);
  }

  async addItem(input: CreatePurchaseItemInput): Promise<PurchaseOrderItem> {
    const db = await this.db();
    const result = await db
      .from('purchase_order_items')
      .insert({
        purchase_order_id: input.purchaseOrderId,
        part_id: input.partId,
        quantity: input.quantity,
        unit_price: input.unitPrice,
      })
      .select('*');
    if (result.error?.code === '42501') throw await this.itemRefusal(input.purchaseOrderId);
    return toPurchaseItem(rowsOf(result, { capability: 'purchases.edit' })[0]);
  }

  async updateItem(id: string, input: UpdatePurchaseItemInput): Promise<PurchaseOrderItem> {
    const db = await this.db();
    const result = await db
      .from('purchase_order_items')
      .update(
        Object.fromEntries(
          Object.entries({ quantity: input.quantity, unit_price: input.unitPrice }).filter(
            ([, v]) => v !== undefined,
          ),
        ) as Record<string, unknown>,
      )
      .eq('id', id)
      .select('*');
    const row = rowsOf(result, { capability: 'purchases.edit' })[0];
    if (!row) throw await this.itemZeroRows(id);
    return toPurchaseItem(row);
  }

  async removeItem(id: string): Promise<void> {
    const db = await this.db();
    const result = await db.from('purchase_order_items').delete().eq('id', id).select('id');
    if (rowsOf(result, { capability: 'purchases.edit' }).length === 0) {
      throw await this.itemZeroRows(id);
    }
  }

  async listFiles(purchaseOrderId: string): Promise<PurchaseOrderFile[]> {
    const db = await this.db();
    return rowsOf(
      await db.from('purchase_order_files').select('*').eq('purchase_order_id', purchaseOrderId),
    ).map(toPurchaseFile);
  }

  async addFile(
    purchaseOrderId: string,
    file: UploadFile,
    kind: PurchaseFileKind,
    options?: UploadOptions,
  ): Promise<PurchaseOrderFile> {
    const ref = await this.files.upload(
      `purchases/${purchaseOrderId}/${objectName(file.name)}`,
      file,
      options,
    );
    const db = await this.db();
    const result = await db
      .from('purchase_order_files')
      .insert({
        purchase_order_id: purchaseOrderId,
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
        entity: 'PurchaseOrder',
        id: purchaseOrderId,
        capability: 'files.upload',
      });
    }
    return toPurchaseFile(rowsOf(result)[0]);
  }

  async removeFile(fileId: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('purchase_order_files')
      .delete()
      .eq('id', fileId)
      .select('id, purchase_order_id');
    const row = await changedRow(client, result, {
      table: 'purchase_order_files',
      id: fileId,
      entity: 'PurchaseOrderFile',
      capability: 'files.delete',
    });
    await this.files.drainDeletions(`purchases/${String(row.purchase_order_id)}/`);
  }

  private async write(
    id: string,
    columns: Record<string, unknown>,
    capability: 'purchases.edit' | 'purchases.cancel',
  ): Promise<PurchaseOrder> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('purchase_orders')
      .update(columns)
      .eq('id', id)
      .select('*');
    if (!result.error && (result.data ?? []).length === 0) {
      // RLS matches only draft or sent orders: a received or cancelled one is not editable.
      const current = await this.getById(id);
      if (current && current.status !== 'draft' && current.status !== 'sent') {
        throw translateError({ code: 'P0001', message: 'order_not_editable' });
      }
    }
    return toPurchaseOrder(
      await changedRow(client, result, {
        table: 'purchase_orders',
        id,
        entity: 'PurchaseOrder',
        capability,
      }),
    );
  }

  /** The item policies only match drafts: say why an item change was refused. */
  private async itemRefusal(orderId: string): Promise<Error> {
    const order = await this.getById(orderId);
    if (order && order.status !== 'draft') {
      return translateError({ code: 'P0001', message: 'order_not_editable' });
    }
    return translateError({ code: '42501', message: 'not_authorized', details: 'purchases.edit' });
  }

  private async itemZeroRows(itemId: string): Promise<Error> {
    const db = await this.db();
    const item = maybeRow(
      await db
        .from('purchase_order_items')
        .select('purchase_order_id')
        .eq('id', itemId)
        .maybeSingle(),
    );
    if (!item)
      return translateError(
        { code: 'PGRST116', message: 'not found' },
        { entity: 'PurchaseOrderItem', id: itemId },
      );
    return this.itemRefusal(String((item as Record<string, unknown>).purchase_order_id));
  }
}

/** Inventory ledger and views (process 5); adjustments through adjust_inventory. */
export class SupabaseInventoryRepository implements InventoryRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  private async db() {
    return loose(await this.getClient());
  }

  async listStock(): Promise<InventoryStock[]> {
    const db = await this.db();
    return rowsOf(await db.from('inventory_stock').select('*')).map(toStock);
  }

  async listMovements(partId?: string): Promise<InventoryMovement[]> {
    const db = await this.db();
    let query = db.from('inventory_movements').select('*');
    if (partId) query = query.eq('part_id', partId);
    return rowsOf(await query)
      .map(toMovement)
      .sort((a, b) => b.movedOn.localeCompare(a.movedOn) || b.createdAt.localeCompare(a.createdAt));
  }

  async lastPurchasePrices(): Promise<PartLastPrice[]> {
    const db = await this.db();
    return rowsOf(await db.from('part_last_purchase_price').select('*')).map(toLastPrice);
  }

  async adjust(partId: string, quantityDelta: number, reason: string): Promise<InventoryMovement> {
    const db = await this.db();
    const { data, error } = await db.rpc('adjust_inventory', {
      p_part_id: partId,
      p_quantity_delta: quantityDelta,
      p_reason: reason,
    });
    if (error)
      throw translateError(error, { entity: 'Part', id: partId, capability: 'inventory.adjust' });
    return toMovement(data);
  }
}
