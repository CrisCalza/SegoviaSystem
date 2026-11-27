import { beforeAll, describe, expect, it, type TestContext } from 'vitest';
import type { Part, PurchaseOrder, Supplier } from '@/domain';
import { todayIso } from '@/lib/calendar';
import type { RuleError } from '../types';
import { ForbiddenError } from '../types';
import { pngFile, type ContractEnv } from './harness';

/**
 * Phase C cases of the repository contract: purchase orders (process 3) and the inventory
 * ledger (process 5). Skipped in TSGDEV while the phase C migrations are not applied.
 */
export function describePhaseCContract(getEnv: () => ContractEnv) {
  let env: ContractEnv;
  let present = true;
  let part: Part;
  let supplier: Supplier;
  let buyerId: string;

  const admin = () => env.services.admin;
  const manager = () => env.services.manager;
  const operator = () => env.services.operator;
  const label = (what: string) => `Contrato ${env.run} ${what}`;
  const skipIfMissing = (ctx: TestContext) => {
    if (!present) ctx.skip();
  };
  /** Receiving and adjusting write the append-only ledger: never in TSGDEV. */
  const skipIfPermanent = (ctx: TestContext) => {
    if (!present || !env.permanentRowsAllowed) ctx.skip();
  };
  const stockOf = async (partId: string) =>
    (await admin().inventory.listStock()).find((s) => s.partId === partId)?.stock ?? 0;

  async function newOrder(): Promise<PurchaseOrder> {
    const order = await operator().purchases.create({
      supplierId: supplier.id,
      buyerId,
      vehicleId: null,
      maintenanceId: null,
      notes: label('compra'),
    });
    env.track('purchase_orders', order.id, String(order.number));
    return order;
  }

  beforeAll(async () => {
    env = getEnv();
    present = await env.hasPhase('C');
    if (!present) return;
    const category = await admin().catalogs.partCategories.create({ name: label('categoría C') });
    env.track('part_categories', category.id, category.name);
    const unit = await admin().catalogs.units.create({
      code: `k${env.run.toLowerCase()}`,
      name: label('unidad C'),
    });
    env.track('units_of_measure', unit.id, unit.name);
    part = await admin().parts.create({
      internalCode: `C${env.run}-C1`,
      name: label('repuesto C'),
      description: null,
      categoryId: category.id,
      unitId: unit.id,
      minStock: 10,
      notes: null,
      isActive: true,
    });
    env.track('parts', part.id, part.name);
    supplier = await admin().suppliers.create({
      name: label('proveedor C'),
      taxId: null,
      phone: null,
      email: null,
      notes: null,
      isActive: true,
    });
    env.track('suppliers', supplier.id, supplier.name);
    const roles = await admin().employees.listRoles();
    const buyer = await admin().employees.create({
      fullName: label('comprador'),
      phone: null,
      roleId: roles.find((r) => r.code === 'buyer')?.id ?? '',
      supervisorId: null,
      isActive: true,
    });
    env.track('employees', buyer.id, buyer.fullName);
    buyerId = buyer.id;
  });

  describe('phase C: purchase orders (process 3)', () => {
    it('draft: edit and items; send needs items; then only receive or cancel', async (ctx) => {
      skipIfMissing(ctx);
      const order = await newOrder();
      expect(order.status).toBe('draft');
      const empty = await operator()
        .purchases.send(order.id, todayIso())
        .catch((e: unknown) => e);
      expect((empty as RuleError).code).toBe('order_without_items');
      const item = await operator().purchases.addItem({
        purchaseOrderId: order.id,
        partId: part.id,
        quantity: 3,
        unitPrice: 12.5,
      });
      await operator().purchases.updateItem(item.id, { quantity: 4 });
      const total = (await admin().purchases.listTotals()).find(
        (x) => x.purchaseOrderId === order.id,
      );
      expect(total).toMatchObject({ itemsCount: 1, total: 50 });
      const sent = await operator().purchases.send(order.id, todayIso());
      expect(sent.status).toBe('sent');
      const locked = await operator()
        .purchases.update(order.id, { notes: 'x' })
        .catch((e: unknown) => e);
      expect((locked as RuleError).code).toBe('order_not_editable');
      const itemLocked = await operator()
        .purchases.updateItem(item.id, { quantity: 1 })
        .catch((e: unknown) => e);
      expect((itemLocked as RuleError).code).toBe('order_not_editable');
    });

    it('receiving raises the stock by each quantity, once; a repeated invoice is refused', async (ctx) => {
      skipIfPermanent(ctx);
      const before = await stockOf(part.id);
      const order = await newOrder();
      await operator().purchases.addItem({
        purchaseOrderId: order.id,
        partId: part.id,
        quantity: 5,
        unitPrice: 2,
      });
      await operator().purchases.send(order.id, todayIso());
      const blank = await operator()
        .purchases.receive(order.id, '  ', null)
        .catch((e: unknown) => e);
      expect((blank as RuleError).code).toBe('invoice_number_required');
      expect(await operator().purchases.receive(order.id, `INV-${env.run}`, todayIso())).toBe(1);
      expect(await stockOf(part.id)).toBe(before + 5);
      const again = await operator()
        .purchases.receive(order.id, `INV-${env.run}`, todayIso())
        .catch((e: unknown) => e);
      expect((again as RuleError).code).toBe('order_not_sent');

      const other = await newOrder();
      await operator().purchases.addItem({
        purchaseOrderId: other.id,
        partId: part.id,
        quantity: 1,
        unitPrice: 2,
      });
      await operator().purchases.send(other.id, todayIso());
      const dup = await operator()
        .purchases.receive(other.id, `inv-${env.run}`.toUpperCase(), todayIso())
        .catch((e: unknown) => e);
      expect((dup as RuleError).code).toBe('duplicate_invoice');
      expect(await stockOf(part.id)).toBe(before + 5);
      const prices = await admin().inventory.lastPurchasePrices();
      expect(prices.find((p) => p.partId === part.id)?.unitPrice).toBe(2);
    });

    it('cancel: only purchases.cancel, with a reason; the stock does not move', async (ctx) => {
      skipIfMissing(ctx);
      const before = await stockOf(part.id);
      const order = await newOrder();
      await operator().purchases.addItem({
        purchaseOrderId: order.id,
        partId: part.id,
        quantity: 2,
        unitPrice: 1,
      });
      await operator().purchases.send(order.id, todayIso());
      await expect(operator().purchases.cancel(order.id, 'No llegó')).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      const cancelled = await manager().purchases.cancel(order.id, 'No llegó');
      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.notes).toContain('No llegó');
      expect(await stockOf(part.id)).toBe(before);
      await expect(operator().purchases.remove(order.id)).rejects.toBeInstanceOf(ForbiddenError);
      await manager().purchases.remove(order.id);
      env.deleted('purchase_orders', order.id);
      expect(await admin().purchases.getById(order.id)).toBeNull();
    });

    it('the invoice file is uploaded and seen from the order', async (ctx) => {
      skipIfMissing(ctx);
      const order = await newOrder();
      const file = await operator().purchases.addFile(order.id, pngFile('factura.png'), 'invoice');
      expect((await admin().purchases.listFiles(order.id)).map((f) => f.id)).toEqual([file.id]);
      expect(await admin().files.getUrl(file.file.id)).toEqual(expect.any(String));
      await expect(operator().purchases.removeFile(file.id)).rejects.toBeInstanceOf(ForbiddenError);
      await manager().purchases.removeFile(file.id);
      expect(await admin().files.getUrl(file.file.id)).toBeNull();
    });
  });

  describe('phase C: inventory (process 5)', () => {
    it('adjustments: inventory.adjust, a reason and never below zero', async (ctx) => {
      skipIfPermanent(ctx);
      const stock = await stockOf(part.id);
      await expect(operator().inventory.adjust(part.id, 1, 'Conteo físico')).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      const short = await manager()
        .inventory.adjust(part.id, 1, 'abc')
        .catch((e: unknown) => e);
      expect((short as RuleError).code).toBe('reason_required');
      const zero = await manager()
        .inventory.adjust(part.id, 0, 'Conteo físico')
        .catch((e: unknown) => e);
      expect((zero as RuleError).code).toBe('invalid_quantity');
      const negative = await manager()
        .inventory.adjust(part.id, -(stock + 1), 'Conteo físico')
        .catch((e: unknown) => e);
      expect((negative as RuleError).code).toBe('negative_stock');
      const movement = await manager().inventory.adjust(part.id, -1, 'Conteo físico');
      expect(movement).toMatchObject({
        kind: 'adjustment',
        quantityDelta: -1,
        movedOn: todayIso(),
      });
      expect(await stockOf(part.id)).toBe(stock - 1);
      const ledger = await admin().inventory.listMovements(part.id);
      expect(ledger.reduce((sum, m) => sum + m.quantityDelta, 0)).toBe(stock - 1);
      const below = (await admin().inventory.listStock()).find((s) => s.partId === part.id);
      expect(below?.belowMin).toBe(true);
    });

    it('a part with movements cannot be deleted: in_use', async (ctx) => {
      skipIfPermanent(ctx);
      const used = await admin()
        .parts.remove(part.id)
        .catch((e: unknown) => e);
      expect((used as RuleError).code).toBe('in_use');
    });
  });
}
