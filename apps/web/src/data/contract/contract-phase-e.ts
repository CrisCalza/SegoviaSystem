import { beforeAll, describe, expect, it, type TestContext } from 'vitest';
import type { MaintenanceType, Part, Vehicle } from '@/domain';
import { todayIso } from '@/lib/calendar';
import type { RuleError } from '../types';
import { ForbiddenError } from '../types';
import type { ContractEnv } from './harness';

/**
 * Phase E cases of the repository contract: suggested parts and the work order of a
 * maintenance (process 2), vehicle retention (process 7) and the audit log. Every row they
 * create can be deleted again (the audit entries stay, as an audit log must). Skipped in TSGDEV
 * while the phase E migrations are not applied.
 */
export function describePhaseEContract(getEnv: () => ContractEnv) {
  let env: ContractEnv;
  let present = true;
  let vehicle: Vehicle;
  let part: Part;
  let type: MaintenanceType;
  let mechanicId: string;

  const admin = () => env.services.admin;
  const manager = () => env.services.manager;
  const operator = () => env.services.operator;
  const label = (what: string) => `Contrato ${env.run} ${what}`;
  const skipIfMissing = (ctx: TestContext) => {
    if (!present) ctx.skip();
  };
  const fail = (p: Promise<unknown>) => p.then(() => null).catch((e: unknown) => e);

  beforeAll(async () => {
    env = getEnv();
    present = await env.hasPhase('E');
    if (!present) return;
    const fleet = await admin().fleets.create({
      name: label('flota E'),
      ownerName: 'Prueba de contrato',
      description: null,
    });
    env.track('fleets', fleet.id, fleet.name);
    const model = await admin().catalogs.vehicleModels.create({
      brand: `Contrato ${env.run} E`,
      model: 'Modelo',
    });
    env.track('vehicle_models', model.id, model.brand);
    vehicle = await admin().vehicles.create({
      fleetId: fleet.id,
      internalCode: `E${env.run}`,
      plate: `E${env.run}`,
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
    const category = await admin().catalogs.partCategories.create({ name: label('categoría E') });
    env.track('part_categories', category.id, category.name);
    const unit = await admin().catalogs.units.create({
      code: `e${env.run.toLowerCase()}`,
      name: label('unidad E'),
    });
    env.track('units_of_measure', unit.id, unit.name);
    part = await admin().parts.create({
      internalCode: `E${env.run}-P1`,
      name: label('repuesto E'),
      description: null,
      categoryId: category.id,
      unitId: unit.id,
      minStock: 0,
      notes: null,
      isActive: true,
    });
    env.track('parts', part.id, part.name);
    type = await admin().catalogs.maintenanceTypes.create({
      name: label('tipo E'),
      description: null,
      frequencyMonths: 3,
      isActive: true,
    });
    env.track('maintenance_types', type.id, type.name);
    const roles = await admin().employees.listRoles();
    const mechanic = await admin().employees.create({
      fullName: label('mecánico E'),
      phone: null,
      roleId: roles.find((r) => r.code === 'mechanic')?.id ?? '',
      supervisorId: null,
      isActive: true,
    });
    env.track('employees', mechanic.id, mechanic.fullName);
    mechanicId = mechanic.id;
  });

  describe('phase E: maintenance types and their work orders (process 2)', () => {
    it('suggested parts: Admin and Jefatura manage them, the Operario reads them', async (ctx) => {
      skipIfMissing(ctx);
      await manager().maintenanceTypeParts.set(type.id, part.id, 2);
      await admin().maintenanceTypeParts.set(type.id, part.id, 3);
      expect(await operator().maintenanceTypeParts.list(type.id)).toMatchObject([
        { partId: part.id, quantity: 3 },
      ]);
      expect(await fail(operator().maintenanceTypeParts.set(type.id, part.id, 1))).toBeInstanceOf(
        ForbiddenError,
      );
    });

    it('the order of a typed maintenance copies its parts; only one open order per maintenance', async (ctx) => {
      skipIfMissing(ctx);
      await admin().maintenanceTypeParts.set(type.id, part.id, 3);
      const maintenance = await manager().maintenances.create({
        vehicleId: vehicle.id,
        title: type.name,
        description: null,
        scheduledOn: todayIso(),
        recurrence: { unit: 'months', every: 3 },
        notes: null,
        maintenanceTypeId: type.id,
      });
      expect(maintenance.maintenanceTypeId).toBe(type.id);
      expect(
        await fail(operator().workOrders.createForMaintenance(maintenance.id, mechanicId)),
      ).toBeInstanceOf(ForbiddenError);
      const result = await manager().workOrders.createForMaintenance(maintenance.id, mechanicId);
      env.track('work_orders', result.workOrderId, label('orden de mantenimiento'));
      expect(await admin().workOrders.listItems(result.workOrderId)).toMatchObject([
        { partId: part.id, quantity: 3 },
      ]);
      // Nobody sells the part: no purchase, reported to buy by hand.
      expect(result.purchaseOrderId).toBeNull();
      expect(result.shortagesWithoutSupplier).toEqual([{ partId: part.id, missing: 3 }]);
      expect(
        (
          (await fail(
            manager().workOrders.createForMaintenance(maintenance.id, mechanicId),
          )) as RuleError
        ).code,
      ).toBe('maintenance_already_has_order');
      await manager().workOrders.cancel(result.workOrderId, '');
      await manager().workOrders.remove(result.workOrderId);
      env.deleted('work_orders', result.workOrderId);
    });
  });

  describe('phase E: vehicle retention and audit log (process 7)', () => {
    it('a vehicle with a work order is kept; the audit log is Admin only', async (ctx) => {
      skipIfMissing(ctx);
      const order = await manager().workOrders.create({
        vehicleId: vehicle.id,
        mechanicId,
        description: label('orden que retiene'),
        notes: null,
      });
      env.track('work_orders', order.id, order.description ?? '');
      expect(((await fail(admin().vehicles.remove(vehicle.id))) as RuleError).code).toBe(
        'vehicle_has_history',
      );
      await manager().workOrders.remove(order.id);
      env.deleted('work_orders', order.id);

      const entries = await admin().audit.list({ tableName: 'vehicles', recordId: vehicle.id });
      expect(entries.some((e) => e.action === 'insert')).toBe(true);
      expect(await fail(manager().audit.list())).toBeInstanceOf(ForbiddenError);
      expect(await fail(operator().audit.list())).toBeInstanceOf(ForbiddenError);
    });
  });
}
