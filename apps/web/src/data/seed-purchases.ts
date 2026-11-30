import type {
  InventoryMovement,
  Part,
  PurchaseOrder,
  PurchaseOrderFile,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  SupplierPart,
} from '@/domain';
import { addDays } from '@/lib/calendar';

/**
 * Phase C sample data: purchase orders in every state; the initial stock enters as the
 * movements of the received orders, and the rest as adjustments with a reason. The author of
 * every order and movement is the first Admin (user-demo-admin in demo mode; seed.sql looks up
 * the first active fleet_admin and skips these rows when there is none).
 */

export const SEED_ADMIN_USER_ID = 'user-demo-admin';
const T = '2026-01-15T08:00:00.000Z';
const stamp = { createdAt: T, updatedAt: T };

interface OrderSpec {
  supplierId: string;
  buyerId: string;
  status: PurchaseOrderStatus;
  /** Days before today it was ordered (sent and later). */
  orderedAgo: number | null;
  receivedAgo: number | null;
  invoice: string | null;
  notes: string | null;
  /** [part index (1-based), quantity] */
  items: Array<[number, number]>;
}

const ORDERS: OrderSpec[] = [
  {
    supplierId: 'sup-1',
    buyerId: 'emp-02',
    status: 'received',
    orderedAgo: 60,
    receivedAgo: 55,
    invoice: 'F-1001',
    notes: 'Compra inicial de filtros y aceite.',
    items: [
      [1, 12],
      [2, 6],
      [5, 6],
      [10, 40],
      [12, 8],
    ],
  },
  {
    supplierId: 'sup-2',
    buyerId: 'emp-03',
    status: 'received',
    orderedAgo: 40,
    receivedAgo: 36,
    invoice: 'D-554',
    notes: null,
    items: [
      [8, 10],
      [15, 4],
      [17, 3],
      [24, 2],
      [26, 4],
    ],
  },
  {
    supplierId: 'sup-3',
    buyerId: 'emp-02',
    status: 'received',
    orderedAgo: 20,
    receivedAgo: 18,
    invoice: 'LL-77',
    notes: null,
    items: [
      [20, 8],
      [21, 4],
      [24, 1],
    ],
  },
  {
    supplierId: 'sup-1',
    buyerId: 'emp-03',
    status: 'sent',
    orderedAgo: 3,
    receivedAgo: null,
    invoice: null,
    notes: 'Pendiente de entrega.',
    items: [
      [3, 2],
      [6, 2],
    ],
  },
  {
    supplierId: 'sup-2',
    buyerId: 'emp-02',
    status: 'draft',
    orderedAgo: null,
    receivedAgo: null,
    invoice: null,
    notes: null,
    items: [[13, 10]],
  },
  {
    supplierId: 'sup-3',
    buyerId: 'emp-03',
    status: 'cancelled',
    orderedAgo: 10,
    receivedAgo: null,
    invoice: null,
    notes: 'Motivo de anulación: el proveedor no tenía existencia.',
    items: [[22, 4]],
  },
];

/**
 * Parts left below their minimum on purpose (the dashboard shows 6): 019 (Disco de freno) and
 * 036 (Manguera de radiador) without stock; 004, 011, 030 and 034 with some stock. Every other
 * part gets an initial count that leaves it above its minimum (a realistic warehouse).
 */
const BELOW_MINIMUM = new Set([4, 11, 19, 30, 34, 36]);
const INITIAL_COUNT = 'Inventario inicial contado en bodega';

/** [part index, quantity delta, reason, days ago] */
const ADJUSTMENTS: Array<[number, number, string, number]> = [
  [4, 3, INITIAL_COUNT, 70],
  [11, 8, INITIAL_COUNT, 70],
  [34, 5, INITIAL_COUNT, 70],
  [30, 1, INITIAL_COUNT, 70],
  [10, -2, 'Derrame durante el traslado a bodega', 30],
  [1, -1, 'Filtro dañado al recibir', 50],
];

const partId = (index: number) => `part-${String(index).padStart(3, '0')}`;

export interface PurchaseSeed {
  purchaseOrders: PurchaseOrder[];
  purchaseOrderItems: PurchaseOrderItem[];
  purchaseOrderFiles: PurchaseOrderFile[];
  inventoryMovements: InventoryMovement[];
}

export function makePurchases(
  today: string,
  supplierParts: SupplierPart[],
  parts: Pick<Part, 'id' | 'minStock'>[] = [],
): PurchaseSeed {
  const purchaseOrders: PurchaseOrder[] = [];
  const purchaseOrderItems: PurchaseOrderItem[] = [];
  const inventoryMovements: InventoryMovement[] = [];
  const priceOf = (supplierId: string, part: string) =>
    supplierParts.find((p) => p.supplierId === supplierId && p.partId === part)?.listPrice ?? 10;

  ORDERS.forEach((o, i) => {
    const id = `po-${i + 1}`;
    const receivedOn = o.receivedAgo === null ? null : addDays(today, -o.receivedAgo);
    purchaseOrders.push({
      id,
      number: i + 1,
      supplierId: o.supplierId,
      buyerId: o.buyerId,
      vehicleId: null,
      maintenanceId: null,
      diagnosisId: null,
      status: o.status,
      orderedOn: o.orderedAgo === null ? null : addDays(today, -o.orderedAgo),
      receivedOn,
      invoiceNumber: o.invoice,
      invoiceDate: receivedOn,
      notes: o.notes,
      createdBy: SEED_ADMIN_USER_ID,
      ...stamp,
    });
    o.items.forEach(([index, quantity], k) => {
      const itemId = `poi-${i + 1}-${k + 1}`;
      purchaseOrderItems.push({
        id: itemId,
        purchaseOrderId: id,
        partId: partId(index),
        quantity,
        unitPrice: priceOf(o.supplierId, partId(index)),
        ...stamp,
      });
      if (o.status === 'received' && receivedOn) {
        inventoryMovements.push({
          id: `mov-${i + 1}-${k + 1}`,
          partId: partId(index),
          quantityDelta: quantity,
          kind: 'purchase',
          purchaseOrderItemId: itemId,
          workOrderItemId: null,
          reason: null,
          movedOn: receivedOn,
          createdBy: SEED_ADMIN_USER_ID,
          createdAt: T,
        });
      }
    });
  });

  ADJUSTMENTS.forEach(([index, delta, reason, ago], i) => {
    inventoryMovements.push({
      id: `mov-adj-${i + 1}`,
      partId: partId(index),
      quantityDelta: delta,
      kind: 'adjustment',
      purchaseOrderItemId: null,
      workOrderItemId: null,
      reason,
      movedOn: addDays(today, -ago),
      createdBy: SEED_ADMIN_USER_ID,
      createdAt: T,
    });
  });

  // Initial count for the rest, so only BELOW_MINIMUM is below (2 to 4 over the minimum).
  const stock = new Map<string, number>();
  for (const m of inventoryMovements) {
    stock.set(m.partId, (stock.get(m.partId) ?? 0) + m.quantityDelta);
  }
  parts.forEach((p, i) => {
    if (BELOW_MINIMUM.has(i + 1) || p.id !== partId(i + 1)) return;
    const target = p.minStock + 2 + (i % 3);
    const current = stock.get(p.id) ?? 0;
    if (current >= p.minStock + 2) return;
    inventoryMovements.push({
      id: `mov-count-${i + 1}`,
      partId: p.id,
      quantityDelta: target - current,
      kind: 'adjustment',
      purchaseOrderItemId: null,
      workOrderItemId: null,
      reason: INITIAL_COUNT,
      movedOn: addDays(today, -70),
      createdBy: SEED_ADMIN_USER_ID,
      createdAt: T,
    });
  });

  return { purchaseOrders, purchaseOrderItems, purchaseOrderFiles: [], inventoryMovements };
}
