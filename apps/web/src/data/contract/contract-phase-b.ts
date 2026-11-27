import { beforeAll, describe, expect, it, type TestContext } from 'vitest';
import type { Part, PartCategory, Supplier, SupplierBranch, UnitOfMeasure } from '@/domain';
import { addDays, todayIso } from '@/lib/calendar';
import type { RuleError } from '../types';
import { ForbiddenError } from '../types';
import { pngFile, type ContractEnv } from './harness';

/**
 * Phase B cases of the repository contract: parts catalog (code rule, files, compatibility) and
 * suppliers with branches, salespeople, process 8 and parts by supplier. Skipped in TSGDEV while
 * the phase B migration is not applied.
 */
export function describePhaseBContract(getEnv: () => ContractEnv) {
  let env: ContractEnv;
  let category: PartCategory;
  let unit: UnitOfMeasure;
  let part: Part;
  let supplier: Supplier;
  let branchA: SupplierBranch;
  let branchB: SupplierBranch;
  let present = true;

  const admin = () => env.services.admin;
  const manager = () => env.services.manager;
  const operator = () => env.services.operator;
  const label = (what: string) => `Contrato ${env.run} ${what}`;
  const skipIfMissing = (ctx: TestContext) => {
    if (!present) ctx.skip();
  };

  beforeAll(async () => {
    env = getEnv();
    present = await env.hasPhase('B');
    if (!present) return;
    category = await admin().catalogs.partCategories.create({ name: label('categoría B') });
    env.track('part_categories', category.id, category.name);
    unit = await admin().catalogs.units.create({
      code: `b${env.run.toLowerCase()}`,
      name: label('unidad B'),
    });
    env.track('units_of_measure', unit.id, unit.name);
    part = await operator().parts.create({
      internalCode: ` c${env.run}  b-1 `,
      name: label('repuesto'),
      description: null,
      categoryId: category.id,
      unitId: unit.id,
      minStock: 3,
      notes: null,
      isActive: true,
    });
    env.track('parts', part.id, part.name);
    supplier = await manager().suppliers.create({
      name: label('proveedor'),
      taxId: null,
      phone: null,
      email: null,
      notes: null,
      isActive: true,
    });
    env.track('suppliers', supplier.id, supplier.name);
    branchA = await manager().suppliers.createBranch({
      supplierId: supplier.id,
      name: 'Centro',
      address: null,
      phone: null,
      isActive: true,
    });
    branchB = await manager().suppliers.createBranch({
      supplierId: supplier.id,
      name: 'Norte',
      address: null,
      phone: null,
      isActive: true,
    });
  });

  describe('phase B: parts catalog', () => {
    it('the internal code is normalized and unique', async (ctx) => {
      skipIfMissing(ctx);
      expect(part.internalCode).toBe(`C${env.run} B-1`);
      expect(await admin().parts.isCodeTaken(`c${env.run} b-1`)).toBe(true);
      const dup = await admin()
        .parts.create({ ...part, internalCode: `C${env.run} B-1` })
        .catch((e: unknown) => e);
      expect((dup as RuleError).code).toBe('duplicate');
    });

    it('the Operario edits but cannot delete; the category is now in use', async (ctx) => {
      skipIfMissing(ctx);
      const edited = await operator().parts.update(part.id, { minStock: 4.5 });
      expect(edited.minStock).toBe(4.5);
      await expect(operator().parts.remove(part.id)).rejects.toBeInstanceOf(ForbiddenError);
      const inUse = await admin()
        .catalogs.partCategories.remove(category.id)
        .catch((e: unknown) => e);
      expect((inUse as RuleError).code).toBe('in_use');
    });

    it('files: upload, change kind, remove (files.delete)', async (ctx) => {
      skipIfMissing(ctx);
      const file = await operator().parts.addFile(part.id, pngFile('ficha.png'), 'datasheet');
      expect(file.kind).toBe('datasheet');
      expect(await admin().files.getUrl(file.file.id)).toEqual(expect.any(String));
      const photo = await operator().parts.setFileKind(file.id, 'photo');
      expect(photo.kind).toBe('photo');
      await expect(operator().parts.removeFile(file.id)).rejects.toBeInstanceOf(ForbiddenError);
      await manager().parts.removeFile(file.id);
      expect(await admin().parts.listFiles(part.id)).toEqual([]);
      expect(await admin().files.getUrl(file.file.id)).toBeNull();
    });

    it('compatibility: add, change years, remove with parts.delete', async (ctx) => {
      skipIfMissing(ctx);
      const model = await admin().catalogs.vehicleModels.create({
        brand: label('marca B'),
        model: 'M',
      });
      env.track('vehicle_models', model.id, model.brand);
      await operator().parts.setCompatibility({
        partId: part.id,
        vehicleModelId: model.id,
        yearFrom: 2018,
        yearTo: null,
      });
      const changed = await operator().parts.setCompatibility({
        partId: part.id,
        vehicleModelId: model.id,
        yearFrom: 2018,
        yearTo: 2024,
      });
      expect(changed.yearTo).toBe(2024);
      const listed = (await admin().catalogs.vehicleModels.list()).find((m) => m.id === model.id);
      expect(listed?.partCount).toBe(1);
      await expect(operator().parts.removeCompatibility(part.id, model.id)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await manager().parts.removeCompatibility(part.id, model.id);
      expect(await admin().parts.listCompatibility(part.id)).toEqual([]);
    });
  });

  describe('phase B: suppliers and salespeople (process 8)', () => {
    it('only suppliers.manage writes; names are unique ignoring case', async (ctx) => {
      skipIfMissing(ctx);
      await expect(operator().suppliers.update(supplier.id, { phone: '1' })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      const dup = await admin()
        .suppliers.create({ ...supplier, name: supplier.name.toUpperCase() })
        .catch((e: unknown) => e);
      expect((dup as RuleError).code).toBe('duplicate');
      const branchDup = await admin()
        .suppliers.createBranch({ ...branchA, name: 'CENTRO' })
        .catch((e: unknown) => e);
      expect((branchDup as RuleError).code).toBe('duplicate');
    });

    it('a new salesperson starts in a branch; moving closes the previous one the day before', async (ctx) => {
      skipIfMissing(ctx);
      const today = todayIso();
      const start = addDays(today, -10);
      const person = await manager().suppliers.createSalesperson({
        fullName: label('vendedor'),
        phone: null,
        email: null,
        branchId: branchA.id,
        assignedFrom: start,
      });
      env.track('salespeople', person.id, person.fullName);
      await expect(
        operator().suppliers.moveSalesperson(person.id, branchB.id, today),
      ).rejects.toBeInstanceOf(ForbiddenError);
      const same = await manager()
        .suppliers.moveSalesperson(person.id, branchA.id, today)
        .catch((e: unknown) => e);
      expect((same as RuleError).code).toBe('already_in_branch');
      const early = await manager()
        .suppliers.moveSalesperson(person.id, branchB.id, start)
        .catch((e: unknown) => e);
      expect((early as RuleError).code).toBe('invalid_date');

      const moved = await manager().suppliers.moveSalesperson(person.id, branchB.id, today);
      expect(moved.assignedTo).toBeNull();
      const history = await admin().suppliers.listAssignments(person.id);
      expect(history.map((a) => [a.branchId, a.assignedFrom, a.assignedTo])).toEqual([
        [branchB.id, today, null],
        [branchA.id, start, addDays(today, -1)],
      ]);

      // Deactivating ends the current assignment today; the history stays.
      await manager().suppliers.updateSalesperson(person.id, { isActive: false });
      const after = await admin().suppliers.listAssignments(person.id);
      expect(after.every((a) => a.assignedTo !== null)).toBe(true);
      const inactive = await manager()
        .suppliers.moveSalesperson(person.id, branchA.id, addDays(today, 1))
        .catch((e: unknown) => e);
      expect((inactive as RuleError).code).toBe('invalid_salesperson');
    });

    it('parts by supplier: add, update the price, remove', async (ctx) => {
      skipIfMissing(ctx);
      const row = await manager().suppliers.setSupplierPart({
        supplierId: supplier.id,
        partId: part.id,
        supplierPartCode: ' X-1 ',
        listPrice: 12.5,
        listPriceOn: todayIso(),
        leadTimeDays: 2,
      });
      expect(row.supplierPartCode).toBe('X-1');
      const updated = await manager().suppliers.setSupplierPart({ ...row, listPrice: 13 });
      expect(updated.listPrice).toBe(13);
      expect(
        (await admin().suppliers.listSupplierParts({ partId: part.id })).map((r) => r.supplierId),
      ).toEqual([supplier.id]);
      await expect(
        operator().suppliers.removeSupplierPart(supplier.id, part.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await manager().suppliers.removeSupplierPart(supplier.id, part.id);
      expect(await admin().suppliers.listSupplierParts({ supplierId: supplier.id })).toEqual([]);
    });
  });
}
