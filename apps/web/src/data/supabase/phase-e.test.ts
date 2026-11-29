import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, seedSql, type AttemptResult, type TestDb } from './test-db';

/**
 * Phase E (migrations 20261127200000_maintenance_types_link, 20261127210000_audit_log and
 * 20261127220000_vehicle_retention): suggested parts and create_work_order_for_maintenance
 * (process 2), the append-only audit log read with audit.read, and the retention of vehicles
 * with history (process 7). Every attempt is rolled back, so all cases share the fixtures.
 */

type Role = 'admin' | 'manager' | 'operator';
const ROLES: Role[] = ['admin', 'manager', 'operator'];

let t: TestDb;
const users = {} as Record<Role, string>;

const FLEET = crypto.randomUUID();
const MODEL = crypto.randomUUID();
const V = crypto.randomUUID();
const V_OOS = crypto.randomUUID();
const V_FREE = crypto.randomUUID();
const MECH = crypto.randomUUID();
const BUYER = crypto.randomUUID();
const P1 = crypto.randomUUID(); // stock 10
const P2 = crypto.randomUUID(); // no stock, sold by SUP
const SUP = crypto.randomUUID();
const TYPE = crypto.randomUUID();
const M = crypto.randomUUID();
const M_DONE = crypto.randomUUID();
const M_OOS = crypto.randomUUID();
const M_PLAIN = crypto.randomUUID();
const WO_HIST = crypto.randomUUID();

const denied = (r: AttemptResult<unknown>) => !r.ok || r.affected === 0;

async function allowed(sql: string, params: unknown[] = []): Promise<Role[]> {
  const out: Role[] = [];
  for (const role of ROLES) {
    if (!denied(await t.attempt('authenticated', users[role], sql, params))) out.push(role);
  }
  return out;
}

async function errorAs(user: string, sql: string, params: unknown[] = []): Promise<string> {
  const r = await t.attempt('authenticated', user, sql, params);
  return r.ok ? 'ok' : r.error;
}

async function inTransaction<T>(user: string, statements: [string, unknown[]][]): Promise<T[]> {
  let rows: T[] = [];
  await t.db
    .transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
      await tx.exec('set local role authenticated');
      for (const [sql, params] of statements) rows = (await tx.query<T>(sql, params)).rows;
      throw new Error('rollback');
    })
    .catch((error: unknown) => {
      if (!(error instanceof Error && error.message === 'rollback')) throw error;
    });
  return rows;
}

const createWo = `select public.create_work_order_for_maintenance($1, $2) as r`;

beforeAll(async () => {
  t = await createTestDb();
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);

  await t.admin(`insert into public.fleets (id, name, owner_name) values ($1, 'F', 'Dueño')`, [
    FLEET,
  ]);
  await t.admin(
    `insert into public.vehicle_models (id, brand, model) values ($1, 'Isuzu', 'NPR')`,
    [MODEL],
  );
  for (const [id, status, demo] of [
    [V, 'available', false],
    [V_OOS, 'out_of_service', false],
    [V_FREE, 'available', true],
  ] as const) {
    await t.admin(
      `insert into public.vehicles
         (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type, status, mileage_km, is_demo)
       values ($1, $2, $3, $3, $4, 2022, 'truck', 'diesel', $5, 1000, $6)`,
      [id, FLEET, `E-${id.slice(0, 6)}`, MODEL, status, demo],
    );
  }
  await t.admin(
    `insert into public.employees (id, full_name, role_id) values
       ($1, 'Mecánico', (select id from public.employee_roles where code = 'mechanic')),
       ($2, 'Comprador', (select id from public.employee_roles where code = 'buyer'))`,
    [MECH, BUYER],
  );
  await t.admin(`insert into public.part_categories (name) values ('Aceites')`);
  await t.admin(`insert into public.units_of_measure (code, name) values ('l', 'Litro')`);
  await t.admin(
    `insert into public.parts (id, internal_code, name, category_id, unit_id)
     select v.id, v.code, v.code, (select id from public.part_categories limit 1),
            (select id from public.units_of_measure limit 1)
     from (values ($1::uuid, 'E-1'), ($2::uuid, 'E-2')) as v (id, code)`,
    [P1, P2],
  );
  await t.admin(
    `insert into public.inventory_movements (part_id, quantity_delta, kind, reason, created_by)
     values ($1, 10, 'adjustment', 'Conteo inicial', $2)`,
    [P1, users.admin],
  );
  await t.admin(`insert into public.suppliers (id, name) values ($1, 'Proveedor')`, [SUP]);
  await t.admin(
    `insert into public.supplier_parts (supplier_id, part_id, list_price) values ($1, $2, 6)`,
    [SUP, P2],
  );
  await t.admin(
    `insert into public.maintenance_types (id, name, frequency_months) values ($1, 'Cambio de aceite', 3)`,
    [TYPE],
  );
  await t.admin(
    `insert into public.maintenance_type_parts (maintenance_type_id, part_id, quantity)
     values ($1, $2, 2), ($1, $3, 3)`,
    [TYPE, P1, P2],
  );
  await t.admin(
    `insert into public.maintenances
       (id, vehicle_id, title, status, scheduled_on, recurrence_unit, recurrence_every,
        maintenance_type_id, completed_on)
     values ($1, $5, 'Cambio de aceite', 'scheduled', current_date, 'months', 3, $7, null),
            ($2, $5, 'Hecho', 'completed', current_date - 30, null, null, null, current_date - 30),
            ($3, $6, 'Fuera', 'scheduled', current_date, null, null, $7, null),
            ($4, $5, 'Sin tipo', 'scheduled', current_date, null, null, null, null)`,
    [M, M_DONE, M_OOS, M_PLAIN, V, V_OOS, TYPE],
  );
  await t.admin(
    `insert into public.work_orders (id, vehicle_id, mechanic_id, created_by) values ($1, $2, $3, $4)`,
    [WO_HIST, V, MECH, users.admin],
  );
}, 120_000);

describe('phase E: suggested parts and create_work_order_for_maintenance (process 2)', () => {
  it('suggested parts: Admin and Jefatura manage them; everyone reads them', async () => {
    expect(
      await allowed(
        `update public.maintenance_type_parts set quantity = 4 where maintenance_type_id = $1 and part_id = $2`,
        [TYPE, P1],
      ),
    ).toEqual(['admin', 'manager']);
    for (const role of ROLES) {
      const r = await t.attempt(
        'authenticated',
        users[role],
        `select 1 from public.maintenance_type_parts`,
      );
      expect(r.ok && r.rows.length).toBe(2);
    }
  });

  it('copies the suggested parts and buys the shortages in a draft purchase', async () => {
    const rows = await inTransaction<{ r: Record<string, unknown>; items: number; po: number }>(
      users.manager,
      [
        [createWo, [M, MECH]],
        [
          `select (select count(*)::int from public.work_order_items i
                   join public.work_orders w on w.id = i.work_order_id where w.maintenance_id = $1) as items,
                  (select count(*)::int from public.purchase_orders o
                   join public.purchase_order_items i on i.purchase_order_id = o.id
                   where o.maintenance_id = $1 and o.status = 'draft' and i.part_id = $2
                     and i.quantity = 3) as po`,
          [M, P2],
        ],
      ],
    );
    expect(rows[0]).toMatchObject({ items: 2, po: 1 });
  });

  it('a maintenance without type gets an order without items and no purchase', async () => {
    const r = await t.attempt<{ r: Record<string, unknown> }>(
      'authenticated',
      users.admin,
      createWo,
      [M_PLAIN, MECH],
    );
    expect(r.ok && r.rows[0]?.r).toMatchObject({ purchase_order_id: null, shortages: [] });
  });

  it('errors: a second open order, not scheduled, out of service, non-mechanic, Operario', async () => {
    const rows = await inTransaction<{ e: string }>(users.admin, [
      [createWo, [M, MECH]],
      [
        `select coalesce((select 'ok' from (select public.create_work_order_for_maintenance($1, $2)) x), 'ok') as e`,
        [M_PLAIN, MECH],
      ],
    ]);
    expect(rows[0]?.e).toBe('ok');
    expect(
      await errorAs(
        users.admin,
        `select public.create_work_order_for_maintenance($1, $2), public.create_work_order_for_maintenance($1, $2)`,
        [M, MECH],
      ),
    ).toBe('maintenance_already_has_order');
    expect(await errorAs(users.admin, createWo, [M_DONE, MECH])).toBe('maintenance_not_scheduled');
    expect(await errorAs(users.admin, createWo, [M_OOS, MECH])).toBe('vehicle_out_of_service');
    expect(await errorAs(users.admin, createWo, [M, BUYER])).toBe('invalid_mechanic');
    expect(await errorAs(users.operator, createWo, [M, MECH])).toBe('not_authorized');
  });

  it('closing the order completes the maintenance and schedules the next one in 3 months', async () => {
    const rows = await inTransaction<{ status: string; next: string }>(users.admin, [
      [`select public.adjust_inventory($1, 5, 'Llegó el aceite')`, [P2]],
      [
        `with c as (select public.create_work_order_for_maintenance($1, $2) as r)
         select public.close_work_order((r ->> 'work_order_id')::uuid, 1200, 'Hecho') from c`,
        [M, MECH],
      ],
      [
        `select (select status from public.maintenances where id = $1) as status,
                (select scheduled_on::text from public.maintenances
                  where vehicle_id = $2 and status = 'scheduled' and title = 'Cambio de aceite'
                    and id <> $1) as next`,
        [M, V],
      ],
    ]);
    const expected = await t.admin<{ d: string }>(
      `select (public.sv_today() + interval '3 months')::date::text as d`,
    );
    expect(rows[0]).toEqual({ status: 'completed', next: expected[0]?.d });
  });
});

describe('phase E: audit log', () => {
  it('only the Admin reads it; nobody writes, edits or deletes it, not even the owner', async () => {
    await t.admin(`update public.vehicles set status = 'in_shop' where id = $1`, [V_FREE]);
    const count = async (role: Role) => {
      const r = await t.attempt<{ n: number }>(
        'authenticated',
        users[role],
        `select count(*)::int as n from public.audit_log`,
      );
      return r.ok ? (r.rows[0]?.n ?? 0) : -1;
    };
    expect(await count('admin')).toBeGreaterThan(0);
    expect(await count('manager')).toBe(0);
    expect(await count('operator')).toBe(0);
    for (const role of ROLES) {
      expect(
        denied(
          await t.attempt(
            'authenticated',
            users[role],
            `insert into public.audit_log (table_name, record_id, action) values ('x', $1, 'insert')`,
            [V],
          ),
        ),
      ).toBe(true);
    }
    await expect(t.admin(`delete from public.audit_log`)).rejects.toThrow(/append_only/);
    await expect(t.admin(`update public.audit_log set action = 'delete'`)).rejects.toThrow(
      /append_only/,
    );
  });

  it('records who changed the vehicle status, but not the notes', async () => {
    const rows = await inTransaction<{ action: string; changed_by: string; details: unknown }>(
      users.admin,
      [
        [`update public.vehicles set notes = 'nota' where id = $1`, [V]],
        [`update public.vehicles set status = 'in_shop' where id = $1`, [V]],
        [
          `select action, changed_by, details from public.audit_log
           where table_name = 'vehicles' and record_id = $1 order by changed_at`,
          [V],
        ],
      ],
    );
    const updates = rows.filter((r) => r.action === 'update');
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      changed_by: users.admin,
      details: { before: { status: 'available' }, after: { status: 'in_shop' } },
    });
  });

  it('records work order state changes and inventory movements', async () => {
    const rows = await inTransaction<{ n: number }>(users.admin, [
      [`update public.work_orders set status = 'in_progress' where id = $1`, [WO_HIST]],
      [`select public.adjust_inventory($1, -1, 'Merma de bodega')`, [P1]],
      [
        `select count(*)::int as n from public.audit_log
         where (table_name = 'work_orders' and record_id = $1 and action = 'update')
            or (table_name = 'inventory_movements' and changed_by = $2)`,
        [WO_HIST, users.admin],
      ],
    ]);
    expect(rows[0]?.n).toBe(2);
  });
});

describe('phase E: vehicle retention (process 7)', () => {
  it('a vehicle with a work order is not deleted; one without history is, and the log keeps it', async () => {
    expect(await errorAs(users.admin, `delete from public.vehicles where id = $1`, [V])).toBe(
      'vehicle_has_history',
    );
    const rows = await inTransaction<{ n: number }>(users.admin, [
      [`delete from public.vehicles where id = $1`, [V_FREE]],
      [
        `select count(*)::int as n from public.audit_log
         where table_name = 'vehicles' and record_id = $1 and action = 'delete'`,
        [V_FREE],
      ],
    ]);
    expect(rows[0]?.n).toBe(1);
  });

  it('an out-of-service vehicle takes no new work order', async () => {
    expect(
      await errorAs(
        users.admin,
        `insert into public.work_orders (vehicle_id, mechanic_id) values ($1, $2)`,
        [V_OOS, MECH],
      ),
    ).toBe('vehicle_out_of_service');
  });

  it('purchases keep their vehicle (restrict) and sample vehicles with history stay', async () => {
    const fk = await t.admin<{ confdeltype: string }>(
      `select confdeltype from pg_constraint where conname = 'purchase_orders_vehicle_id_fkey'`,
    );
    expect(fk[0]?.confdeltype).toBe('r');
    const rows = await inTransaction<{ deleted: number; left: number }>(users.admin, [
      [`insert into public.work_orders (vehicle_id, mechanic_id) values ($1, $2)`, [V_FREE, MECH]],
      [
        `select public.delete_demo_vehicles() as deleted,
                (select count(*)::int from public.vehicles where id = $1) as left`,
        [V_FREE],
      ],
    ]);
    expect(rows[0]).toEqual({ deleted: 0, left: 1 });
  });
});

describe('phase E: seed', () => {
  it('loads the suggested parts once; the seed rows enter the audit log as system changes', async () => {
    const db = await createTestDb();
    await db.createUser('fleet_admin', true);
    await db.db.exec(seedSql());
    const query = `select
        (select count(*) from public.maintenance_type_parts)::int as type_parts,
        (select count(*) from public.audit_log where table_name = 'vehicles')::int as vehicles,
        (select count(*) from public.audit_log where changed_by is not null)::int as by_user`;
    const [first] = await db.admin<Record<string, number>>(query);
    expect(first).toMatchObject({ type_parts: 5, vehicles: 25, by_user: 0 });
    await db.db.exec(seedSql());
    const [again] = await db.admin<Record<string, number>>(query);
    expect(again).toEqual(first);
    await db.db.close();
  }, 60_000);
});

describe('phase E: repeatability', () => {
  it('the three migrations can be run twice', async () => {
    const db = await createTestDb({ stopBefore: '20261128900000' });
    await db.rerunMigrations(['20261127200000', '20261127210000', '20261127220000']);
    await db.db.close();
  }, 60_000);
});
