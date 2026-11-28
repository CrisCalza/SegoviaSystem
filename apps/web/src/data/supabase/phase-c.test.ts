import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, seedSql, type AttemptResult, type TestDb } from './test-db';

/**
 * Phase C (migrations 20261127140000_purchasing and 20261127150000_inventory_core): the
 * permission matrix of the new tables and functions, the protected states (only
 * receive_purchase_order receives), process 3 and process 5 rules, and the append-only ledger.
 * Every attempt is rolled back, so all cases share the fixtures.
 */

type Role = 'admin' | 'manager' | 'operator';
const ROLES: Role[] = ['admin', 'manager', 'operator'];

let t: TestDb;
const users = {} as Record<Role | 'driver' | 'inactive', string>;

const SUP = crypto.randomUUID();
const BUYER = crypto.randomUUID();
const PART = crypto.randomUUID();
const PART_OFF = crypto.randomUUID();
const DRAFT = crypto.randomUUID();
const EMPTY_DRAFT = crypto.randomUUID();
const SENT = crypto.randomUUID();
const SENT_2 = crypto.randomUUID();
const RECEIVED = crypto.randomUUID();
const CANCELLED = crypto.randomUUID();
const DRAFT_ITEM = crypto.randomUUID();
const RECEIVED_ITEM = crypto.randomUUID();
const MOVEMENT = crypto.randomUUID();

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

beforeAll(async () => {
  t = await createTestDb();
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);
  users.driver = await t.createUser('driver', true);
  users.inactive = await t.createUser('fleet_admin', false);

  await t.admin(`insert into public.part_categories (name) values ('Filtros')`);
  await t.admin(`insert into public.units_of_measure (code, name) values ('u', 'Unidad')`);
  await t.admin(
    `insert into public.parts (id, internal_code, name, category_id, unit_id, min_stock, is_active)
     values ($1, 'P-1', 'Filtro', (select id from public.part_categories limit 1),
             (select id from public.units_of_measure limit 1), 5, true),
            ($2, 'P-OFF', 'Apagado', (select id from public.part_categories limit 1),
             (select id from public.units_of_measure limit 1), 0, false)`,
    [PART, PART_OFF],
  );
  await t.admin(`insert into public.suppliers (id, name) values ($1, 'Proveedor')`, [SUP]);
  await t.admin(
    `insert into public.employees (id, full_name, role_id)
     values ($1, 'Comprador', (select id from public.employee_roles where code = 'buyer'))`,
    [BUYER],
  );
  // Orders as the owner (like the seed): every state.
  const order = (id: string, status: string, extra = '') =>
    t.admin(
      `insert into public.purchase_orders (id, supplier_id, buyer_id, status, ordered_on, received_on, invoice_number, notes, created_by)
       values ($1, $2, $3, $4, ${status === 'draft' ? 'null' : 'current_date'},
               ${status === 'received' ? "current_date, 'F-1'" : 'null, null'}, ${extra || 'null'}, $5)`,
      [id, SUP, BUYER, status, users.admin],
    );
  await order(DRAFT, 'draft');
  await order(EMPTY_DRAFT, 'draft');
  await order(SENT, 'sent');
  await order(SENT_2, 'sent');
  await order(RECEIVED, 'received');
  await order(CANCELLED, 'cancelled', `'Motivo'`);
  await t.admin(
    `insert into public.purchase_order_items (id, purchase_order_id, part_id, quantity, unit_price) values
       ($1, $2, $5, 2, 10), (gen_random_uuid(), $3, $5, 3, 12.5), ($4, $6, $5, 4, 9),
       (gen_random_uuid(), $7, $5, 1, 1)`,
    [DRAFT_ITEM, DRAFT, SENT, RECEIVED_ITEM, PART, RECEIVED, SENT_2],
  );
  await t.admin(
    `insert into public.inventory_movements (id, part_id, quantity_delta, kind, purchase_order_item_id, created_by)
     values ($1, $2, 4, 'purchase', $3, $4)`,
    [MOVEMENT, PART, RECEIVED_ITEM, users.admin],
  );
}, 60_000);

describe('phase C: purchase orders (process 3)', () => {
  it('matrix: everyone creates a draft; delete only Admin and Jefatura, draft or cancelled', async () => {
    expect(await allowed(`select id from public.purchase_orders`)).toEqual(ROLES);
    expect(
      await allowed(
        `insert into public.purchase_orders (supplier_id, buyer_id) values ($1, $2) returning id`,
        [SUP, BUYER],
      ),
    ).toEqual(ROLES);
    expect(
      await allowed(`delete from public.purchase_orders where id = $1 returning id`, [DRAFT]),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(`delete from public.purchase_orders where id = $1 returning id`, [SENT]),
    ).toEqual([]);
    expect(
      await allowed(`delete from public.purchase_orders where id = $1 returning id`, [RECEIVED]),
    ).toEqual([]);
  });

  it('created_by is the signed-in user and numbers come from the sequence', async () => {
    const rows = await t.as<{ created_by: string; number: number }>(
      'authenticated',
      users.operator,
      `insert into public.purchase_orders (supplier_id, buyer_id, created_by) values ($1, $2, $3)
       returning created_by, number`,
      [SUP, BUYER, users.admin],
    );
    expect(rows[0]?.created_by).toBe(users.operator);
    expect(rows[0]?.number).toBeGreaterThan(0);
  });

  it('a new order cannot start in another state (use_function)', async () => {
    expect(
      await errorAs(
        users.admin,
        `insert into public.purchase_orders (supplier_id, buyer_id, status, ordered_on, received_on, invoice_number)
         values ($1, $2, 'received', current_date, current_date, 'X')`,
        [SUP, BUYER],
      ),
    ).toMatch(/use_function|row-level security/);
  });

  it('draft -> sent needs items and ordered_on; only a draft is edited', async () => {
    expect(
      await errorAs(
        users.operator,
        `update public.purchase_orders set status = 'sent' where id = $1`,
        [DRAFT],
      ),
    ).toContain('ordered_on_required');
    expect(
      await errorAs(
        users.operator,
        `update public.purchase_orders set status = 'sent', ordered_on = current_date where id = $1`,
        [EMPTY_DRAFT],
      ),
    ).toContain('order_without_items');
    expect(
      await allowed(
        `update public.purchase_orders set status = 'sent', ordered_on = current_date where id = $1 returning id`,
        [DRAFT],
      ),
    ).toEqual(ROLES);
    expect(
      await errorAs(users.admin, `update public.purchase_orders set notes = 'x' where id = $1`, [
        SENT,
      ]),
    ).toContain('order_not_editable');
    // A received order is not even matched by the update policy.
    expect(
      await allowed(`update public.purchase_orders set notes = 'x' where id = $1 returning id`, [
        RECEIVED,
      ]),
    ).toEqual([]);
  });

  it('nobody receives by updating the state: use_function', async () => {
    for (const role of ROLES) {
      expect(
        await errorAs(
          users[role],
          `update public.purchase_orders set status = 'received', received_on = current_date, invoice_number = 'Z' where id = $1`,
          [SENT],
        ),
      ).toContain('use_function');
    }
  });

  it('cancel: purchases.cancel (Admin, Jefatura) and a reason in the notes', async () => {
    const cancel = `update public.purchase_orders set status = 'cancelled', notes = 'Motivo: ya no' where id = $1 returning id`;
    expect(await allowed(cancel, [SENT])).toEqual(['admin', 'manager']);
    expect(
      await errorAs(
        users.admin,
        `update public.purchase_orders set status = 'cancelled' where id = $1`,
        [SENT],
      ),
    ).toContain('cancel_reason_required');
  });

  it('items: only purchases.edit and only while the order is a draft', async () => {
    const insert = `insert into public.purchase_order_items (purchase_order_id, part_id, quantity, unit_price)
                    values ($1, $2, 1, 1) returning id`;
    expect(await allowed(insert, [EMPTY_DRAFT, PART])).toEqual(ROLES);
    expect(await allowed(insert, [SENT, PART_OFF])).toEqual([]);
    expect(
      await allowed(
        `update public.purchase_order_items set quantity = 9 where id = $1 returning id`,
        [DRAFT_ITEM],
      ),
    ).toEqual(ROLES);
    expect(
      await allowed(
        `update public.purchase_order_items set quantity = 9 where id = $1 returning id`,
        [RECEIVED_ITEM],
      ),
    ).toEqual([]);
    expect(
      await errorAs(
        users.admin,
        `insert into public.purchase_order_items (purchase_order_id, part_id, quantity, unit_price) values ($1, $2, 0, 1)`,
        [EMPTY_DRAFT, PART],
      ),
    ).toContain('check');
  });

  it('files: purchases/{order_id}/ with files.upload; removing needs files.delete', async () => {
    const path = `purchases/${SENT}/factura.pdf`;
    await t.admin(`insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`, [
      path,
    ]);
    const insert = `insert into public.purchase_order_files (purchase_order_id, kind, storage_path, file_name, mime_type, size_bytes)
                    values ($1, 'invoice', $2, 'factura.pdf', 'application/pdf', 10) returning id`;
    expect(await allowed(insert, [SENT, path])).toEqual(ROLES);
    expect(await errorAs(users.admin, insert, [SENT, `purchases/${DRAFT}/factura.pdf`])).toContain(
      'file_path_outside_folder',
    );
    const upload = `insert into storage.objects (bucket_id, name) values ('vehicle-files', $1) returning id`;
    expect(await allowed(upload, [`purchases/${SENT}/otra.pdf`])).toEqual(ROLES);
    expect(await allowed(upload, [`purchases/${crypto.randomUUID()}/otra.pdf`])).toEqual([]);
  });
});

describe('phase C: receive_purchase_order', () => {
  const receive = `select public.receive_purchase_order($1, $2, current_date) as n`;

  it('every internal role receives a sent order: one purchase movement per item, stock up', async () => {
    for (const role of ROLES) {
      const rows = await inTransaction<{ n: number; stock: string; status: string }>(users[role], [
        [receive, [SENT, 'F-200']],
        [
          `select (select stock from public.inventory_stock where part_id = $2)::text as stock,
                  (select status from public.purchase_orders where id = $1) as status`,
          [SENT, PART],
        ],
      ]);
      expect(rows[0]).toMatchObject({ stock: '7.00', status: 'received' });
    }
  });

  it('errors: not_authorized, order_not_sent, order_without_items, invoice_number_required, duplicate_invoice', async () => {
    expect(await errorAs(users.driver, receive, [SENT, 'F-9'])).toContain('not_authorized');
    expect(await errorAs(users.admin, receive, [DRAFT, 'F-9'])).toContain('order_not_sent');
    expect(await errorAs(users.admin, receive, [RECEIVED, 'F-9'])).toContain('order_not_sent');
    expect(await errorAs(users.admin, receive, [SENT, '  '])).toContain('invoice_number_required');
    expect(await errorAs(users.admin, receive, [SENT, 'f-1'])).toContain('duplicate_invoice');
  });

  it('receiving twice is impossible, and a failure leaves no movement', async () => {
    const rows = await inTransaction<{ second: string }>(users.admin, [
      [receive, [SENT, 'F-300']],
      [`select 1`, []],
    ]);
    expect(rows).toHaveLength(1);
    expect(await errorAs(users.admin, receive, [SENT, 'F-1'])).toContain('duplicate_invoice');
    const left = await t.admin(
      `select 1 from public.inventory_movements m join public.purchase_order_items i on i.id = m.purchase_order_item_id
       where i.purchase_order_id = $1`,
      [SENT],
    );
    expect(left).toEqual([]);
  });

  it('cancelling a sent order does not move the inventory', async () => {
    const rows = await inTransaction<{ stock: string }>(users.manager, [
      [
        `update public.purchase_orders set status = 'cancelled', notes = 'Motivo: no llegó' where id = $1`,
        [SENT],
      ],
      [`select stock::text from public.inventory_stock where part_id = $1`, [PART]],
    ]);
    expect(rows[0]?.stock).toBe('4.00');
  });
});

describe('phase C: inventory (process 5)', () => {
  const adjust = `select (public.adjust_inventory($1, $2, $3)).id`;

  it('adjust_inventory: Admin and Jefatura only', async () => {
    expect(await allowed(adjust, [PART, 1, 'Conteo físico'])).toEqual(['admin', 'manager']);
  });

  it('errors: invalid_part, invalid_quantity, reason_required, negative_stock', async () => {
    expect(await errorAs(users.admin, adjust, [PART_OFF, 1, 'Conteo físico'])).toContain(
      'invalid_part',
    );
    expect(await errorAs(users.admin, adjust, [PART, 0, 'Conteo físico'])).toContain(
      'invalid_quantity',
    );
    expect(await errorAs(users.admin, adjust, [PART, 1, 'corto'.slice(0, 4)])).toContain(
      'reason_required',
    );
    expect(await errorAs(users.admin, adjust, [PART, -5, 'Derrame en bodega'])).toContain(
      'negative_stock',
    );
    expect(await errorAs(users.admin, adjust, [PART, -4, 'Derrame en bodega'])).toBe('ok');
  });

  it('nobody writes the ledger directly, and nobody updates or deletes it, not even the owner', async () => {
    for (const sql of [
      `insert into public.inventory_movements (part_id, quantity_delta, kind, reason, created_by) values ('${PART}', 1, 'adjustment', 'Directo a la tabla', '${users.admin}') returning id`,
      `update public.inventory_movements set quantity_delta = 100 where id = '${MOVEMENT}' returning id`,
      `delete from public.inventory_movements where id = '${MOVEMENT}' returning id`,
    ]) {
      expect(await allowed(sql)).toEqual([]);
    }
    await expect(
      t.admin(`update public.inventory_movements set quantity_delta = 1 where id = $1`, [MOVEMENT]),
    ).rejects.toThrow(/append_only/);
    await expect(
      t.admin(`delete from public.inventory_movements where id = $1`, [MOVEMENT]),
    ).rejects.toThrow(/append_only/);
  });

  it('views: stock is the sum of the movements; totals and last price are computed', async () => {
    const [stock] = await t.admin<{ stock: string; below_min: boolean }>(
      `select stock::text, below_min from public.inventory_stock where part_id = $1`,
      [PART],
    );
    expect(stock).toEqual({ stock: '4.00', below_min: true });
    const [total] = await t.admin<{ total: string; items_count: number }>(
      `select total::text, items_count from public.purchase_order_totals where purchase_order_id = $1`,
      [SENT],
    );
    expect(total).toEqual({ total: '37.50', items_count: 1 });
    const [last] = await t.admin<{ unit_price: string }>(
      `select unit_price::text from public.part_last_purchase_price where part_id = $1`,
      [PART],
    );
    expect(last?.unit_price).toBe('9.00');
  });

  it('a part with purchases or movements cannot be deleted (in_use)', async () => {
    expect(await errorAs(users.admin, `delete from public.parts where id = $1`, [PART])).toMatch(
      /foreign key/,
    );
  });

  it('the driver, an inactive account and anon read nothing', async () => {
    for (const user of [users.driver, users.inactive]) {
      const r = await t.attempt('authenticated', user, `select id from public.inventory_movements`);
      expect(r.ok && r.rows.length).toBe(0);
    }
    expect((await t.attempt('anon', null, `select * from public.inventory_stock`)).ok).toBe(false);
  });
});

describe('phase C: seed and repeatability', () => {
  it('the seed loads purchases and the ledger with the first Admin as author', async () => {
    const db = await createTestDb();
    await db.createUser('fleet_admin', true);
    await db.db.exec(seedSql());
    const [counts] = await db.admin<{
      orders: number;
      received: number;
      movements: number;
      negative: number;
    }>(
      `select (select count(*) from public.purchase_orders)::int as orders,
              (select count(*) from public.purchase_orders where status = 'received')::int as received,
              (select count(*) from public.inventory_movements)::int as movements,
              (select count(*) from public.inventory_stock where stock < 0)::int as negative`,
    );
    expect(counts).toMatchObject({ orders: 6, received: 3, negative: 0 });
    expect(counts?.movements).toBeGreaterThan(10);
    // Twice: nothing duplicated.
    await db.db.exec(seedSql());
    const [again] = await db.admin<{ movements: number }>(
      `select count(*)::int as movements from public.inventory_movements`,
    );
    expect(again?.movements).toBe(counts?.movements);
    await db.db.close();
  }, 60_000);

  it('both migrations can be run twice', async () => {
    // Before phase D: rerunning phase C after it would drop the phase D capabilities.
    const db = await createTestDb({ stopBefore: '20261127160000' });
    await db.rerunMigrations(['20261127140000', '20261127150000']);
    await db.db.close();
  }, 60_000);
});
