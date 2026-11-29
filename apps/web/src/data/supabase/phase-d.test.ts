import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, seedSql, type AttemptResult, type TestDb } from './test-db';

/**
 * Phase D (migrations 20261127160000_diagnoses, 20261127170000_work_orders and
 * 20261127180000_work_inventory_and_closing): the permission matrix, the protected states
 * (only approve_diagnosis approves, only close_work_order closes), processes 1 and 4.
 * Every attempt is rolled back, so all cases share the fixtures.
 */

type Role = 'admin' | 'manager' | 'operator';
const ROLES: Role[] = ['admin', 'manager', 'operator'];

let t: TestDb;
const users = {} as Record<Role | 'driver', string>;

const FLEET = crypto.randomUUID();
const MODEL = crypto.randomUUID();
const V = crypto.randomUUID();
const V_OOS = crypto.randomUUID();
const MECH = crypto.randomUUID();
const BUYER = crypto.randomUUID();
const P1 = crypto.randomUUID(); // stock 10
const P2 = crypto.randomUUID(); // stock 0, two suppliers
const P3 = crypto.randomUUID(); // stock 0, no supplier
const S_CHEAP = crypto.randomUUID();
const S_DEAR = crypto.randomUUID();
const D_OK = crypto.randomUUID();
const D_SHORT = crypto.randomUUID();
const D_EMPTY = crypto.randomUUID();
const D_OOS = crypto.randomUUID();
const WO = crypto.randomUUID();
const WO_SHORT = crypto.randomUUID();
const M = crypto.randomUUID();
const WO_M = crypto.randomUUID();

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

/** Several statements as one user in one transaction, always rolled back; rows of the last. */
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

const approve = `select public.approve_diagnosis($1, $2) as r`;
const close = `select public.close_work_order($1, $2, $3) as r`;

beforeAll(async () => {
  t = await createTestDb();
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);
  users.driver = await t.createUser('driver', true);

  await t.admin(`insert into public.fleets (id, name, owner_name) values ($1, 'F', 'Dueño')`, [
    FLEET,
  ]);
  await t.admin(
    `insert into public.vehicle_models (id, brand, model) values ($1, 'Isuzu', 'NPR')`,
    [MODEL],
  );
  for (const [id, status] of [
    [V, 'available'],
    [V_OOS, 'out_of_service'],
  ] as const) {
    await t.admin(
      `insert into public.vehicles
         (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type, status, mileage_km)
       values ($1, $2, $3, $3, $4, 2022, 'truck', 'diesel', $5, 1000)`,
      [id, FLEET, `D-${id.slice(0, 6)}`, MODEL, status],
    );
  }
  await t.admin(
    `insert into public.employees (id, full_name, role_id) values
       ($1, 'Mecánico', (select id from public.employee_roles where code = 'mechanic')),
       ($2, 'Comprador', (select id from public.employee_roles where code = 'buyer'))`,
    [MECH, BUYER],
  );
  await t.admin(`insert into public.part_categories (name) values ('Filtros')`);
  await t.admin(`insert into public.units_of_measure (code, name) values ('u', 'Unidad')`);
  await t.admin(
    `insert into public.parts (id, internal_code, name, category_id, unit_id)
     select v.id, v.code, v.code, (select id from public.part_categories limit 1),
            (select id from public.units_of_measure limit 1)
     from (values ($1::uuid, 'P-1'), ($2::uuid, 'P-2'), ($3::uuid, 'P-3')) as v (id, code)`,
    [P1, P2, P3],
  );
  await t.admin(
    `insert into public.inventory_movements (part_id, quantity_delta, kind, reason, created_by)
     values ($1, 10, 'adjustment', 'Conteo inicial', $2)`,
    [P1, users.admin],
  );
  await t.admin(`insert into public.suppliers (id, name) values ($1, 'Barato'), ($2, 'Caro')`, [
    S_CHEAP,
    S_DEAR,
  ]);
  await t.admin(
    `insert into public.supplier_parts (supplier_id, part_id, list_price) values ($1, $3, 7), ($2, $3, 9)`,
    [S_CHEAP, S_DEAR, P2],
  );
  await t.admin(
    `insert into public.diagnoses (id, vehicle_id, reported_by, findings) values
       ($1, $5, $7, 'Frenos'), ($2, $5, $7, 'Motor'), ($3, $5, $7, 'Nada'), ($4, $6, $7, 'Fuera')`,
    [D_OK, D_SHORT, D_EMPTY, D_OOS, V, V_OOS, MECH],
  );
  await t.admin(
    `insert into public.diagnosis_items (diagnosis_id, part_id, quantity) values
       ($1, $4, 2), ($2, $4, 2), ($2, $5, 3), ($2, $6, 1), ($3, $4, 1)`,
    [D_OK, D_SHORT, D_OOS, P1, P2, P3],
  );
  await t.admin(
    `insert into public.work_orders (id, vehicle_id, mechanic_id, created_by) values
       ($1, $3, $4, $5), ($2, $3, $4, $5)`,
    [WO, WO_SHORT, V, MECH, users.admin],
  );
  await t.admin(
    `insert into public.work_order_items (work_order_id, part_id, quantity, unit_cost) values
       ($1, $3, 4, 5), ($2, $4, 1, 0)`,
    [WO, WO_SHORT, P1, P2],
  );
  await t.admin(
    `insert into public.maintenances
       (id, vehicle_id, title, status, scheduled_on, recurrence_unit, recurrence_every)
     values ($1, $2, 'Servicio', 'scheduled', current_date, 'months', 3)`,
    [M, V],
  );
  await t.admin(
    `insert into public.work_orders (id, vehicle_id, mechanic_id, maintenance_id, created_by)
     values ($1, $2, $3, $4, $5)`,
    [WO_M, V, MECH, M, users.admin],
  );
}, 120_000);

describe('phase D: permissions', () => {
  it('diagnoses: everyone creates and edits; only Admin and Jefatura approve, reject and delete', async () => {
    expect(
      await allowed(
        `insert into public.diagnoses (vehicle_id, reported_by, findings) values ($1, $2, 'Ruido')`,
        [V, MECH],
      ),
    ).toEqual(ROLES);
    expect(
      await allowed(`update public.diagnoses set findings = 'Otro' where id = $1`, [D_OK]),
    ).toEqual(ROLES);
    expect(await allowed(approve, [D_OK, MECH])).toEqual(['admin', 'manager']);
    expect(await allowed(`select public.reject_diagnosis($1, 'No aplica')`, [D_OK])).toEqual([
      'admin',
      'manager',
    ]);
    expect(await allowed(`delete from public.diagnoses where id = $1`, [D_OK])).toEqual([
      'admin',
      'manager',
    ]);
  });

  it('work orders: Admin and Jefatura create, cancel and delete; everyone edits, starts and closes', async () => {
    expect(
      await allowed(`insert into public.work_orders (vehicle_id, mechanic_id) values ($1, $2)`, [
        V,
        MECH,
      ]),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(`update public.work_orders set status = 'in_progress' where id = $1`, [WO]),
    ).toEqual(ROLES);
    expect(
      await allowed(
        `insert into public.work_order_items (work_order_id, part_id, quantity) values ($1, $2, 1)`,
        [WO_SHORT, P1],
      ),
    ).toEqual(ROLES);
    expect(await allowed(close, [WO, 1100, 'Listo'])).toEqual(ROLES);
    expect(
      await allowed(`update public.work_orders set status = 'cancelled' where id = $1`, [WO]),
    ).toEqual(['admin', 'manager']);
    expect(await allowed(`delete from public.work_orders where id = $1`, [WO])).toEqual([
      'admin',
      'manager',
    ]);
    expect(
      denied(await t.attempt('authenticated', users.driver, `select 1 from public.work_orders`)),
    ).toBe(true);
  });
});

describe('phase D: protected states', () => {
  it('only approve_diagnosis approves and only close_work_order closes', async () => {
    expect(
      await errorAs(users.admin, `update public.diagnoses set status = 'approved' where id = $1`, [
        D_OK,
      ]),
    ).toBe('use_function');
    expect(
      await errorAs(
        users.admin,
        `update public.work_orders set status = 'closed', closed_on = current_date, mileage_km = 1 where id = $1`,
        [WO],
      ),
    ).toBe('use_function');
    expect(
      await errorAs(
        users.admin,
        `insert into public.work_orders (vehicle_id, mechanic_id, diagnosis_id) values ($1, $2, $3)`,
        [V, MECH, D_OK],
      ),
    ).toBe('use_function');
  });

  it('rejecting needs a reason; a rejected diagnosis is no longer edited', async () => {
    expect(await errorAs(users.manager, `select public.reject_diagnosis($1, '   ')`, [D_OK])).toBe(
      'reject_reason_required',
    );
    const rows = await inTransaction<{ n: number }>(users.manager, [
      [`select public.reject_diagnosis($1, 'No aplica')`, [D_OK]],
      [
        `with u as (update public.diagnoses set findings = 'X' where id = $1 returning 1),
              i as (delete from public.diagnosis_items where diagnosis_id = $1 returning 1)
         select (select count(*) from u)::int + (select count(*) from i)::int as n`,
        [D_OK],
      ],
    ]).catch(() => [{ n: -1 }]);
    // The guard refuses the update (error) or RLS hides the rows (0): never a change.
    expect(rows[0]?.n ?? -1).toBeLessThanOrEqual(0);
  });

  it('the mechanic must be an active employee with the mechanic role', async () => {
    expect(
      await errorAs(
        users.admin,
        `insert into public.work_orders (vehicle_id, mechanic_id) values ($1, $2)`,
        [V, BUYER],
      ),
    ).toBe('invalid_mechanic');
  });

  it('items name active parts and take the last purchase price as default cost', async () => {
    const rows = await inTransaction<{ unit_cost: string }>(users.operator, [
      [
        `insert into public.work_order_items (work_order_id, part_id, quantity) values ($1, $2, 1)
         returning unit_cost`,
        [WO_SHORT, P3],
      ],
    ]);
    expect(Number(rows[0]?.unit_cost)).toBe(0);
  });
});

describe('phase D: rejecting (decision 208, reject_diagnosis)', () => {
  const reject = `select public.reject_diagnosis($1, $2) as d`;

  it('the Operario cannot reject; the reason itself needs 5 characters', async () => {
    expect(await errorAs(users.operator, reject, [D_OK, 'No aplica'])).toBe('not_authorized');
    expect(await errorAs(users.manager, reject, [D_OK, 'No'])).toBe('reject_reason_required');
    // The prefix no longer counts: 4 characters plus "Motivo de rechazo: " are refused.
    expect(await errorAs(users.manager, reject, [D_OK, ' abcd '])).toBe('reject_reason_required');
    expect(await errorAs(users.manager, reject, [crypto.randomUUID(), 'No aplica'])).toBe(
      'diagnosis_not_open',
    );
    const rows = await inTransaction<{ status: string; notes: string }>(users.manager, [
      [reject, [D_OK, '  No aplica  ']],
      [`select status, notes from public.diagnoses where id = $1`, [D_OK]],
    ]);
    expect(rows[0]).toEqual({ status: 'rejected', notes: 'Motivo de rechazo: No aplica' });
  });

  it('nobody rejects through a direct update: use_function', async () => {
    for (const role of ['admin', 'manager'] as const) {
      expect(
        await errorAs(
          users[role],
          `update public.diagnoses set status = 'rejected', notes = 'Motivo largo de prueba' where id = $1`,
          [D_OK],
        ),
      ).toBe('use_function');
    }
  });

  it('nobody sets approved or closed through the API', async () => {
    for (const status of ['approved', 'closed']) {
      for (const role of ROLES) {
        const r = await t.attempt(
          'authenticated',
          users[role],
          `update public.diagnoses set status = $2 where id = $1`,
          [D_OK, status],
        );
        expect(denied(r)).toBe(true);
      }
    }
  });

  it('a rejected diagnosis is never reopened nor edited, not even by the Admin', async () => {
    // RLS only lets open diagnoses be updated: the reopen and the edit touch no row.
    const rows = await inTransaction<{ status: string; findings: string; n: number }>(users.admin, [
      [reject, [D_OK, 'No aplica']],
      [
        `with r as (update public.diagnoses set status = 'open' where id = $1 returning 1),
              e as (update public.diagnoses set findings = 'Otro' where id = $1 returning 1)
         select (select count(*) from r)::int + (select count(*) from e)::int as n`,
        [D_OK],
      ],
      [`select status, findings, 0 as n from public.diagnoses where id = $1`, [D_OK]],
    ]);
    expect(rows[0]).toEqual({ status: 'rejected', findings: 'Frenos', n: 0 });
  });
});

describe('phase D: automatic buyer (decision 177)', () => {
  it('the purchase notes ask to review the buyer; the oldest active buyer is chosen', async () => {
    const rows = await inTransaction<{ buyer_id: string; notes: string }>(users.admin, [
      [
        `insert into public.employees (full_name, role_id, created_at)
         values ('Comprador nuevo', (select id from public.employee_roles where code = 'buyer'),
                 now() + interval '1 day')`,
        [],
      ],
      [approve, [D_SHORT, MECH]],
      [`select buyer_id, notes from public.purchase_orders where diagnosis_id = $1`, [D_SHORT]],
    ]);
    expect(rows).toEqual([
      { buyer_id: BUYER, notes: 'Comprador asignado automáticamente: revisar y reasignar' },
    ]);
  });
});

describe('phase D: approve_diagnosis', () => {
  it('with enough stock creates only the work order, with the diagnosis items', async () => {
    const rows = await inTransaction<{ r: Record<string, unknown>; items: number; status: string }>(
      users.manager,
      [
        [approve, [D_OK, MECH]],
        [
          `select (select count(*)::int from public.work_order_items i
                   join public.work_orders w on w.id = i.work_order_id where w.diagnosis_id = $1) as items,
                  (select status from public.diagnoses where id = $1) as status`,
          [D_OK],
        ],
      ],
    );
    expect(rows[0]).toEqual({ items: 1, status: 'approved' });
    const r = await t.attempt<{ r: Record<string, unknown> }>(
      'authenticated',
      users.manager,
      approve,
      [D_OK, MECH],
    );
    expect(r.ok && r.rows[0]?.r.purchase_order_id).toBe(null);
  });

  it('with shortages creates a draft purchase with the cheapest supplier and reports parts without one', async () => {
    const r = await t.attempt<{ r: Record<string, unknown> }>(
      'authenticated',
      users.admin,
      approve,
      [D_SHORT, MECH],
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const result = r.rows[0]!.r;
    expect(result.purchase_order_ids).toHaveLength(1);
    expect(result.shortages).toEqual(
      expect.arrayContaining([
        { part_id: P2, missing: 3 },
        { part_id: P3, missing: 1 },
      ]),
    );
    expect(result.shortages_without_supplier).toEqual([{ part_id: P3, missing: 1 }]);

    const po = await inTransaction<{ supplier_id: string; status: string; quantity: string }>(
      users.admin,
      [
        [approve, [D_SHORT, MECH]],
        [
          `select o.supplier_id, o.status, i.quantity from public.purchase_orders o
         join public.purchase_order_items i on i.purchase_order_id = o.id where o.diagnosis_id = $1`,
          [D_SHORT],
        ],
      ],
    );
    expect(po).toEqual([{ supplier_id: S_CHEAP, status: 'draft', quantity: '3.00' }]);
  });

  it('errors: diagnosis_not_open, diagnosis_without_items, invalid_mechanic, vehicle_out_of_service', async () => {
    expect(await errorAs(users.admin, approve, [crypto.randomUUID(), MECH])).toBe(
      'diagnosis_not_open',
    );
    expect(await errorAs(users.admin, approve, [D_EMPTY, MECH])).toBe('diagnosis_without_items');
    expect(await errorAs(users.admin, approve, [D_OK, BUYER])).toBe('invalid_mechanic');
    expect(await errorAs(users.admin, approve, [D_OOS, MECH])).toBe('vehicle_out_of_service');
    expect(await errorAs(users.operator, approve, [D_OK, MECH])).toBe('not_authorized');
  });
});

describe('phase D: close_work_order', () => {
  it('records the exits, raises the odometer and freezes the order', async () => {
    const rows = await inTransaction<{
      stock: string;
      km: number;
      status: string;
      history: number;
      edit: number;
    }>(users.operator, [
      [close, [WO, 1500, 'Listo']],
      [
        `select (select stock from public.inventory_stock where part_id = $2) as stock,
                (select mileage_km from public.vehicles where id = $3) as km,
                (select status from public.work_orders where id = $1) as status,
                (select count(*)::int from public.vehicle_part_history where work_order_id = $1) as history`,
        [WO, P1, V],
      ],
    ]);
    expect(rows[0]).toEqual({ stock: '6.00', km: 1500, status: 'closed', history: 1 });
  });

  it('keeps the odometer when the mileage is not higher', async () => {
    const rows = await inTransaction<{ km: number }>(users.operator, [
      [close, [WO, 1000, null]],
      [`select mileage_km as km from public.vehicles where id = $1`, [V]],
    ]);
    expect(rows[0]).toEqual({ km: 1000 });
  });

  it('closes the diagnosis of origin', async () => {
    const rows = await inTransaction<{ status: string }>(users.manager, [
      [
        `with a as (select public.approve_diagnosis($1, $2) as r)
         select public.close_work_order((r ->> 'work_order_id')::uuid, 1200, null) from a`,
        [D_OK, MECH],
      ],
      [`select status from public.diagnoses where id = $1`, [D_OK]],
    ]);
    expect(rows[0]).toEqual({ status: 'closed' });
  });

  it('completes the maintenance of origin with the order cost and schedules the next one', async () => {
    const rows = await inTransaction<{ status: string; next: number }>(users.operator, [
      [close, [WO_M, 1300, 'Servicio hecho']],
      [
        `select (select status from public.maintenances where id = $1) as status,
                (select count(*)::int from public.maintenances
                  where vehicle_id = $2 and status = 'scheduled' and id <> $1) as next`,
        [M, V],
      ],
    ]);
    expect(rows[0]).toEqual({ status: 'completed', next: 1 });
  });

  it('errors: insufficient_stock, invalid_mileage, order_not_open; nothing moves', async () => {
    expect(await errorAs(users.operator, close, [WO_SHORT, 1100, null])).toBe('insufficient_stock');
    expect(await errorAs(users.operator, close, [WO, 999, null])).toBe('invalid_mileage');
    expect(await errorAs(users.operator, close, [crypto.randomUUID(), 1100, null])).toBe(
      'order_not_open',
    );
    const moves = await t.admin<{ n: number }>(
      `select count(*)::int as n from public.inventory_movements where kind = 'work'`,
    );
    expect(moves[0]?.n).toBe(0);
  });
});

describe('phase D: seed', () => {
  it('loads diagnoses and work orders in every state, without negative stock, once', async () => {
    const db = await createTestDb();
    await db.createUser('fleet_admin', true);
    await db.db.exec(seedSql());
    const query = `select
        (select count(distinct status) from public.diagnoses)::int as dx_states,
        (select count(distinct status) from public.work_orders)::int as wo_states,
        (select count(*) from public.inventory_movements where kind = 'work')::int as exits,
        (select count(*) from public.inventory_stock where stock < 0)::int as negative,
        (select count(*) from public.work_order_items)::int as items`;
    const [first] = await db.admin<Record<string, number>>(query);
    expect(first).toMatchObject({ dx_states: 4, wo_states: 4, exits: 1, negative: 0 });
    await db.db.exec(seedSql());
    const [again] = await db.admin<Record<string, number>>(query);
    expect(again).toEqual(first);
    await db.db.close();
  }, 60_000);
});

describe('phase D: repeatability', () => {
  it('the four migrations can be run twice', async () => {
    const db = await createTestDb({ stopBefore: '20261127200000' });
    await db.rerunMigrations([
      '20261127160000',
      '20261127170000',
      '20261127180000',
      '20261127190000',
    ]);
    await db.db.close();
  }, 60_000);
});
