import { beforeAll, describe, expect, it, type TestContext } from 'vitest';
import type { Diagnosis, Part, Vehicle, WorkOrder } from '@/domain';
import { todayIso } from '@/lib/calendar';
import type { RuleError } from '../types';
import { ForbiddenError } from '../types';
import type { ContractEnv } from './harness';

/**
 * Phase D cases of the repository contract: diagnoses (process 1) and work orders (process 4).
 * Approving and closing leave rows nobody can delete (an approved diagnosis, ledger exits), so
 * they run only where permanent rows are allowed (the demo layer). Skipped in TSGDEV while the
 * phase D migrations are not applied.
 */
export function describePhaseDContract(getEnv: () => ContractEnv) {
  let env: ContractEnv;
  let present = true;
  let vehicle: Vehicle;
  let part: Part;
  let mechanicId: string;
  let reporterId: string;

  const admin = () => env.services.admin;
  const manager = () => env.services.manager;
  const operator = () => env.services.operator;
  const label = (what: string) => `Contrato ${env.run} ${what}`;
  const skipIfMissing = (ctx: TestContext) => {
    if (!present) ctx.skip();
  };
  const skipIfPermanent = (ctx: TestContext) => {
    if (!present || !env.permanentRowsAllowed) ctx.skip();
  };
  const fail = (p: Promise<unknown>) => p.then(() => null).catch((e: unknown) => e);

  async function newDiagnosis(): Promise<Diagnosis> {
    const d = await operator().diagnoses.create({
      vehicleId: vehicle.id,
      reportedBy: reporterId,
      diagnosedOn: todayIso(),
      mileageKm: null,
      findings: label('diagnóstico'),
      notes: null,
    });
    env.track('diagnoses', d.id, d.findings);
    return d;
  }

  async function newWorkOrder(): Promise<WorkOrder> {
    const w = await manager().workOrders.create({
      vehicleId: vehicle.id,
      mechanicId,
      description: label('orden de trabajo'),
      notes: null,
    });
    env.track('work_orders', w.id, w.description ?? '');
    return w;
  }

  beforeAll(async () => {
    env = getEnv();
    present = await env.hasPhase('D');
    if (!present) return;
    const fleet = await admin().fleets.create({
      name: label('flota D'),
      ownerName: 'Prueba de contrato',
      description: null,
    });
    env.track('fleets', fleet.id, fleet.name);
    const model = await admin().catalogs.vehicleModels.create({
      brand: `Contrato ${env.run} D`,
      model: 'Modelo',
    });
    env.track('vehicle_models', model.id, model.brand);
    vehicle = await admin().vehicles.create({
      fleetId: fleet.id,
      internalCode: `D${env.run}`,
      plate: `D${env.run}`,
      vin: null,
      modelId: model.id,
      year: 2023,
      color: null,
      type: 'truck',
      fuelType: 'diesel',
      mileageKm: 1000,
      status: 'available',
      notes: null,
      circulationCardExpiresOn: null,
    });
    env.track('vehicles', vehicle.id, vehicle.internalCode);
    const category = await admin().catalogs.partCategories.create({ name: label('categoría D') });
    env.track('part_categories', category.id, category.name);
    const unit = await admin().catalogs.units.create({
      code: `d${env.run.toLowerCase()}`,
      name: label('unidad D'),
    });
    env.track('units_of_measure', unit.id, unit.name);
    part = await admin().parts.create({
      internalCode: `D${env.run}-P1`,
      name: label('repuesto D'),
      description: null,
      categoryId: category.id,
      unitId: unit.id,
      minStock: 0,
      notes: null,
      isActive: true,
    });
    env.track('parts', part.id, part.name);
    const roles = await admin().employees.listRoles();
    const roleId = (code: string) => roles.find((r) => r.code === code)?.id ?? '';
    const mechanic = await admin().employees.create({
      fullName: label('mecánico'),
      phone: null,
      roleId: roleId('mechanic'),
      supervisorId: null,
      isActive: true,
    });
    env.track('employees', mechanic.id, mechanic.fullName);
    mechanicId = mechanic.id;
    const buyer = await admin().employees.create({
      fullName: label('comprador D'),
      phone: null,
      roleId: roleId('buyer'),
      supervisorId: null,
      isActive: true,
    });
    env.track('employees', buyer.id, buyer.fullName);
    reporterId = mechanic.id;
  });

  describe('phase D: diagnoses (process 1)', () => {
    it('open: edit and items; the Operario cannot reject; a short reason is refused', async (ctx) => {
      skipIfMissing(ctx);
      const d = await newDiagnosis();
      expect(d.status).toBe('open');
      await operator().diagnoses.update(d.id, { findings: label('diagnóstico editado') });
      await operator().diagnoses.setItem(d.id, part.id, 2);
      await operator().diagnoses.setItem(d.id, part.id, 3);
      expect(await admin().diagnoses.listItems(d.id)).toMatchObject([{ quantity: 3 }]);
      expect(await fail(operator().diagnoses.reject(d.id, 'No aplica'))).toBeInstanceOf(
        ForbiddenError,
      );
      expect(((await fail(manager().diagnoses.reject(d.id, 'No'))) as RuleError).code).toBe(
        'reject_reason_required',
      );
    });

    it('rejected: never edited again; delete is Admin or Jefatura', async (ctx) => {
      skipIfMissing(ctx);
      const d = await newDiagnosis();
      const rejected = await manager().diagnoses.reject(d.id, 'No requiere repuestos');
      expect(rejected.status).toBe('rejected');
      expect(rejected.notes).toContain('Motivo de rechazo: No requiere repuestos');
      expect(
        ((await fail(admin().diagnoses.update(d.id, { findings: 'x' }))) as RuleError).code,
      ).toBe('diagnosis_not_editable');
      expect(((await fail(admin().diagnoses.setItem(d.id, part.id, 1))) as RuleError).code).toBe(
        'diagnosis_not_editable',
      );
      expect(await fail(operator().diagnoses.remove(d.id))).toBeInstanceOf(ForbiddenError);
      await manager().diagnoses.remove(d.id);
      env.deleted('diagnoses', d.id);
      expect(await admin().diagnoses.getById(d.id)).toBeNull();
    });

    it('approve: refusals without items or with a non-mechanic; Operario may not', async (ctx) => {
      skipIfMissing(ctx);
      const d = await newDiagnosis();
      expect(((await fail(manager().diagnoses.approve(d.id, mechanicId))) as RuleError).code).toBe(
        'diagnosis_without_items',
      );
      await operator().diagnoses.setItem(d.id, part.id, 1);
      // A well-formed id that is no employee: the function answers invalid_mechanic.
      expect(
        ((await fail(manager().diagnoses.approve(d.id, crypto.randomUUID()))) as RuleError).code,
      ).toBe('invalid_mechanic');
      // A malformed id never reaches the function in Supabase: Postgres refuses the uuid
      // (22P02, invalid_value). The demo layer has no uuids, so it answers invalid_mechanic.
      expect(
        ((await fail(manager().diagnoses.approve(d.id, `${mechanicId}-x`))) as RuleError).code,
      ).toBe(env.name === 'supabase' ? 'invalid_value' : 'invalid_mechanic');
      expect(await fail(operator().diagnoses.approve(d.id, mechanicId))).toBeInstanceOf(
        ForbiddenError,
      );
      expect((await admin().diagnoses.getById(d.id))?.status).toBe('open');
    });

    it('approve with a shortage: the work order and the shortage report, all at once', async (ctx) => {
      skipIfPermanent(ctx);
      const d = await newDiagnosis();
      await operator().diagnoses.setItem(d.id, part.id, 2);
      const result = await manager().diagnoses.approve(d.id, mechanicId);
      expect(result.shortages).toEqual([{ partId: part.id, missing: 2 }]);
      // No supplier sells the part: no purchase, reported to buy by hand.
      expect(result.purchaseOrderId).toBeNull();
      expect(result.shortagesWithoutSupplier).toEqual([{ partId: part.id, missing: 2 }]);
      const wo = await admin().workOrders.getById(result.workOrderId);
      expect(wo).toMatchObject({ status: 'open', diagnosisId: d.id, mechanicId });
      expect((await admin().diagnoses.getById(d.id))?.status).toBe('approved');
      expect(((await fail(manager().diagnoses.approve(d.id, mechanicId))) as RuleError).code).toBe(
        'diagnosis_not_open',
      );
    });
  });

  describe('phase D: work orders (process 4)', () => {
    it('open -> in progress; items; only Admin and Jefatura create, cancel and delete', async (ctx) => {
      skipIfMissing(ctx);
      expect(
        await fail(
          operator().workOrders.create({
            vehicleId: vehicle.id,
            mechanicId,
            description: label('no'),
            notes: null,
          }),
        ),
      ).toBeInstanceOf(ForbiddenError);
      const w = await newWorkOrder();
      expect(w.status).toBe('open');
      const started = await operator().workOrders.start(w.id);
      expect(started.status).toBe('in_progress');
      const item = await operator().workOrders.addItem({
        workOrderId: w.id,
        partId: part.id,
        quantity: 2,
        unitCost: 5,
      });
      await operator().workOrders.updateItem(item.id, { quantity: 3 });
      const total = (await admin().workOrders.listTotals()).find((t) => t.workOrderId === w.id);
      expect(total).toMatchObject({ itemsCount: 1, totalCost: 15 });
      expect(await fail(operator().workOrders.cancel(w.id, ''))).toBeInstanceOf(ForbiddenError);
      await manager().workOrders.cancel(w.id, 'Prueba de contrato');
      expect(
        (
          (await fail(
            operator().workOrders.addItem({ workOrderId: w.id, partId: part.id, quantity: 1 }),
          )) as RuleError
        ).code,
      ).toBe('order_not_editable');
      await manager().workOrders.remove(w.id);
      env.deleted('work_orders', w.id);
    });

    it('close: invalid mileage and insufficient stock move nothing', async (ctx) => {
      skipIfMissing(ctx);
      const w = await newWorkOrder();
      await operator().workOrders.addItem({
        workOrderId: w.id,
        partId: part.id,
        quantity: 1,
        unitCost: 0,
      });
      expect(((await fail(operator().workOrders.close(w.id, 10, null))) as RuleError).code).toBe(
        'invalid_mileage',
      );
      const short = (await fail(operator().workOrders.close(w.id, 1500, null))) as RuleError;
      expect(short.code).toBe('insufficient_stock');
      expect(JSON.parse(short.detail ?? '[]')).toEqual([{ part_id: part.id, missing: 1 }]);
      expect((await admin().workOrders.getById(w.id))?.status).toBe('open');
      await manager().workOrders.cancel(w.id, '');
    });

    it('close with stock: exits, odometer, frozen order and the vehicle history', async (ctx) => {
      skipIfPermanent(ctx);
      await admin().inventory.adjust(part.id, 5, 'Conteo de contrato');
      const w = await newWorkOrder();
      await operator().workOrders.addItem({
        workOrderId: w.id,
        partId: part.id,
        quantity: 2,
        unitCost: 4,
      });
      await operator().workOrders.close(w.id, 1800, 'Listo');
      const closed = await admin().workOrders.getById(w.id);
      expect(closed).toMatchObject({ status: 'closed', mileageKm: 1800 });
      expect((await admin().vehicles.getById(vehicle.id))?.mileageKm).toBe(1800);
      const stock = (await admin().inventory.listStock()).find((s) => s.partId === part.id);
      expect(stock?.stock).toBe(3);
      expect(await admin().workOrders.partHistory(vehicle.id)).toMatchObject([
        { workOrderId: w.id, partId: part.id, quantity: 2, unitCost: 4 },
      ]);
      expect(((await fail(operator().workOrders.close(w.id, 1900, null))) as RuleError).code).toBe(
        'order_not_open',
      );
    });
  });
}
