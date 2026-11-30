import { beforeAll, describe, expect, it, type TestContext } from 'vitest';
import type { Part, Supplier, Vehicle, VehicleModel } from '@/domain';
import { ForbiddenError, NotFoundError, type RuleError } from '../types';
import type { ContractEnv } from './harness';

/**
 * VEH-11, Ficha → Compatibles: listCompatibleForVehicle (model and years, stock state, lowest
 * list price) and addCompatibilityBatch (batch insert that skips existing rows). Nothing
 * permanent: no inventory movements (stock stays 0, "Sin existencia"); supplier prices and
 * compatibility rows go with their supplier, parts and model. Needs phases B and C.
 */
export function describeCompatibleContract(getEnv: () => ContractEnv) {
  let env: ContractEnv;
  let present = true;
  let model: VehicleModel;
  let vehicle: Vehicle;
  let parts: Part[] = [];
  let supplier: Supplier;

  const admin = () => env.services.admin;
  const manager = () => env.services.manager;
  const operator = () => env.services.operator;
  const label = (what: string) => `Contrato ${env.run} ${what}`;
  const skipIfMissing = (ctx: TestContext) => {
    if (!present) ctx.skip();
  };

  beforeAll(async () => {
    env = getEnv();
    present = (await env.hasPhase('B')) && (await env.hasPhase('C'));
    if (!present) return;
    const fleet = await admin().fleets.create({
      name: label('flota compatibles'),
      ownerName: 'Prueba de contrato',
      description: null,
    });
    env.track('fleets', fleet.id, fleet.name);
    model = await admin().catalogs.vehicleModels.create({
      brand: `Contrato ${env.run} K`,
      model: 'Modelo',
    });
    env.track('vehicle_models', model.id, model.brand);
    vehicle = await admin().vehicles.create({
      fleetId: fleet.id,
      internalCode: `K${env.run}`,
      plate: `K${env.run}`,
      vin: null,
      modelId: model.id,
      year: 2014,
      color: null,
      type: 'truck',
      fuelType: 'diesel',
      mileageKm: 1000,
      status: 'available',
      notes: null,
      circulationCardExpiresOn: null,
    });
    env.track('vehicles', vehicle.id, vehicle.internalCode);
    const category = await admin().catalogs.partCategories.create({ name: label('categoría K') });
    env.track('part_categories', category.id, category.name);
    const unit = await admin().catalogs.units.create({
      code: `v${env.run.toLowerCase()}`,
      name: label('unidad K'),
    });
    env.track('units_of_measure', unit.id, unit.name);
    parts = [];
    for (const n of [1, 2, 3, 4]) {
      const part = await admin().parts.create({
        internalCode: `K${env.run}-P${n}`,
        name: label(`repuesto K${n}`),
        description: null,
        categoryId: category.id,
        unitId: unit.id,
        minStock: n,
        notes: null,
        isActive: true,
      });
      env.track('parts', part.id, part.name);
      parts.push(part);
    }
    supplier = await admin().suppliers.create({
      name: label('proveedor K'),
      taxId: null,
      phone: null,
      email: null,
      notes: null,
      isActive: true,
    });
    env.track('suppliers', supplier.id, supplier.name);
  });

  const part = (i: number) => parts[i] as Part;

  describe('VEH-11: compatible parts in the vehicle record', () => {
    it('a vehicle with no compatible parts gets an empty list; an unknown vehicle is not found', async (ctx) => {
      skipIfMissing(ctx);
      expect(await operator().parts.listCompatibleForVehicle(vehicle.id)).toEqual([]);
      await expect(
        admin().parts.listCompatibleForVehicle('00000000-0000-4000-8000-000000000000'),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('the Operario adds in batch; existing rows are skipped and keep their years', async (ctx) => {
      skipIfMissing(ctx);
      await operator().parts.setCompatibility({
        partId: part(0).id,
        vehicleModelId: model.id,
        yearFrom: 2010,
        yearTo: 2012,
      });
      const first = await operator().parts.addCompatibilityBatch({
        vehicleModelId: model.id,
        partIds: [part(0).id, part(1).id, part(2).id],
        yearFrom: null,
        yearTo: null,
      });
      expect(first).toEqual({ added: 2, skipped: 1 });
      const second = await operator().parts.addCompatibilityBatch({
        vehicleModelId: model.id,
        partIds: [part(1).id, part(3).id],
        yearFrom: 2014,
        yearTo: 2014,
      });
      expect(second).toEqual({ added: 1, skipped: 1 });
      const rows = await admin().parts.listCompatibility(part(0).id);
      expect(rows).toEqual([
        { partId: part(0).id, vehicleModelId: model.id, yearFrom: 2010, yearTo: 2012 },
      ]);
    });

    it('lists by model and year, with stock state and the lowest list price', async (ctx) => {
      skipIfMissing(ctx);
      await admin().suppliers.setSupplierPart({
        supplierId: supplier.id,
        partId: part(1).id,
        supplierPartCode: null,
        listPrice: 14.5,
        listPriceOn: null,
        leadTimeDays: null,
      });
      const rows = await manager().parts.listCompatibleForVehicle(vehicle.id);
      // Part 1 (2010-2012) does not cover 2014; parts 2, 3 (all years) and 4 (2014) do.
      expect(rows.map((r) => r.part.id)).toEqual([part(1).id, part(2).id, part(3).id]);
      expect(rows[0]).toMatchObject({
        stock: 0,
        minStock: 2,
        state: 'out',
        belowMin: true,
        lowestListPrice: 14.5,
      });
      expect(rows[1]?.lowestListPrice).toBeNull();
      expect(rows[2]).toMatchObject({ yearFrom: 2014, yearTo: 2014 });
    });

    it('rules: no parts, reversed years, unknown model or part', async (ctx) => {
      skipIfMissing(ctx);
      const base = {
        vehicleModelId: model.id,
        partIds: [part(0).id],
        yearFrom: null,
        yearTo: null,
      };
      const empty = await operator()
        .parts.addCompatibilityBatch({ ...base, partIds: [] })
        .catch((e: unknown) => e);
      expect((empty as RuleError).code).toBe('invalid_value');
      const reversed = await operator()
        .parts.addCompatibilityBatch({ ...base, yearFrom: 2020, yearTo: 2018 })
        .catch((e: unknown) => e);
      expect((reversed as RuleError).code).toBe('invalid_value');
      await expect(
        operator().parts.addCompatibilityBatch({
          ...base,
          vehicleModelId: '00000000-0000-4000-8000-000000000000',
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        operator().parts.addCompatibilityBatch({
          ...base,
          partIds: ['00000000-0000-4000-8000-000000000000'],
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('removing from the model is parts.delete: the Operario cannot, the Jefatura can', async (ctx) => {
      skipIfMissing(ctx);
      await expect(
        operator().parts.removeCompatibility(part(2).id, model.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await manager().parts.removeCompatibility(part(2).id, model.id);
      const rows = await admin().parts.listCompatibleForVehicle(vehicle.id);
      expect(rows.map((r) => r.part.id)).toEqual([part(1).id, part(3).id]);
    });
  });
}
