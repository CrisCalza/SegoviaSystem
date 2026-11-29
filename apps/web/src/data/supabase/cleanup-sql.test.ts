import { describe, expect, it } from 'vitest';
import { cleanupSqlBlock } from '../../../../../supabase/tests/cleanup-plan.mjs';
import { createTestDb } from './test-db';

/**
 * The SQL block the security check prints for its leftovers (cleanup-plan.mjs), run against
 * every migration in PGlite: the real triggers (vehicles_keep_history, the work order and
 * purchase guards) let it remove a vehicle with a diagnosis, a work order and a purchase, and
 * its check stops it when rows that are not from the test changed.
 */
describe('cleanup SQL block (PGlite)', () => {
  it('removes documents, then the vehicle, then people, catalogs and the fleet', async () => {
    const db = await createTestDb();
    const admin = await db.createUser('fleet_admin', true);
    const id = () => crypto.randomUUID();
    const fleet: string = id();
    const model: string = id();
    const vehicle: string = id();
    const mechanic: string = id();
    const buyer: string = id();
    const supplier: string = id();
    const dx: string = id();
    const wo: string = id();
    const po: string = id();
    await db.admin(
      `insert into public.fleets (id, name, owner_name) values ($1, 'Seguridad X', 'P')`,
      [fleet],
    );
    await db.admin(
      `insert into public.vehicle_models (id, brand, model) values ($1, 'Seguridad X', 'M')`,
      [model],
    );
    await db.admin(
      `insert into public.vehicles (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type)
       values ($1, $2, 'SABCDE1', 'SABCDE1', $3, 2024, 'truck', 'diesel')`,
      [vehicle, fleet, model],
    );
    await db.admin(
      `insert into public.employees (id, full_name, role_id) values
         ($1, 'Seguridad X mecánico', (select id from public.employee_roles where code = 'mechanic')),
         ($2, 'Seguridad X comprador', (select id from public.employee_roles where code = 'buyer'))`,
      [mechanic, buyer],
    );
    await db.admin(`insert into public.suppliers (id, name) values ($1, 'Seguridad X proveedor')`, [
      supplier,
    ]);
    await db.admin(
      `insert into public.diagnoses (id, vehicle_id, reported_by, findings) values ($1, $2, $3, 'Seguridad X')`,
      [dx, vehicle, mechanic],
    );
    await db.admin(
      `insert into public.work_orders (id, vehicle_id, mechanic_id, status, description, created_by)
       values ($1, $2, $3, 'in_progress', 'Seguridad X', $4)`,
      [wo, vehicle, mechanic, admin],
    );
    await db.admin(
      `insert into public.purchase_orders (id, supplier_id, buyer_id, vehicle_id, status, ordered_on, notes, created_by)
       values ($1, $2, $3, $4, 'sent', current_date, 'Seguridad X', $5)`,
      [po, supplier, buyer, vehicle, admin],
    );
    // The rule itself: the vehicle cannot go first.
    await expect(db.admin(`delete from public.vehicles where id = $1`, [vehicle])).rejects.toThrow(
      /vehicle_has_history/,
    );

    const count = async (table: string) =>
      (await db.admin<{ n: number }>(`select count(*)::int as n from public.${table}`))[0]?.n ?? 0;
    const rowsByTable = new Map([
      ['vehicles', [vehicle]],
      ['fleets', [fleet]],
      ['vehicle_models', [model]],
      ['employees', [mechanic, buyer]],
      ['suppliers', [supplier]],
      ['diagnoses', [dx]],
      ['work_orders', [wo]],
      ['purchase_orders', [po]],
    ]);
    const baseline: Record<string, number> = {};
    for (const table of rowsByTable.keys()) {
      baseline[table] = (await count(table)) - (rowsByTable.get(table)?.length ?? 0);
    }

    // A changed baseline (someone else's row): the check stops everything.
    const wrong = cleanupSqlBlock({
      title: 't',
      rowsByTable,
      baseline: { ...baseline, vehicles: (baseline.vehicles ?? 0) + 1 },
    });
    await expect(db.db.exec(wrong)).rejects.toThrow(/ajenas a la prueba/);
    await db.db.exec('rollback').catch(() => undefined);
    expect(await count('work_orders')).toBe((baseline.work_orders ?? 0) + 1);

    await db.db.exec(cleanupSqlBlock({ title: 't', rowsByTable, baseline }));
    for (const [table, ids] of rowsByTable) {
      const left = await db.admin(`select id from public.${table} where id = any ($1::uuid[])`, [
        ids,
      ]);
      expect(left, table).toEqual([]);
    }
    await db.db.close();
  }, 120_000);
});
