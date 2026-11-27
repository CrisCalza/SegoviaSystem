import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type AttemptResult, type TestDb } from './test-db';

/**
 * Phase B (migration 20261127130000_parts_and_suppliers): the permission matrix of the new
 * tables by role and operation, process 8 (move_salesperson and its errors, one branch at a
 * time, deactivation), the parts file folder, the legacy tables and the functions rewritten for
 * them. Every attempt is rolled back, so all cells share the fixtures.
 */

type Role = 'admin' | 'manager' | 'operator';
const ROLES: Role[] = ['admin', 'manager', 'operator'];

let t: TestDb;
const users = {} as Record<Role | 'driver' | 'inactive', string>;

const PART = crypto.randomUUID();
const PART_FREE = crypto.randomUUID();
const CATEGORY = crypto.randomUUID();
const UNIT = crypto.randomUUID();
const MODEL = crypto.randomUUID();
const SUPPLIER = crypto.randomUUID();
const SUPPLIER_OFF = crypto.randomUUID();
const B1 = crypto.randomUUID();
const B2 = crypto.randomUUID();
const B_OFF = crypto.randomUUID();
const B_OF_OFF_SUPPLIER = crypto.randomUUID();
const SP = crypto.randomUUID();
const SP_NEW = crypto.randomUUID();
const SP_OFF = crypto.randomUUID();
const FILE_PATH = `parts/${PART}/ficha.pdf`;

const denied = (r: AttemptResult<unknown>) => !r.ok || r.affected === 0;

async function allowed(sql: string, params: unknown[] = []): Promise<Role[]> {
  const result: Role[] = [];
  for (const role of ROLES) {
    if (!denied(await t.attempt('authenticated', users[role], sql, params))) result.push(role);
  }
  return result;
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

async function errorAs(user: string, sql: string, params: unknown[] = []): Promise<string> {
  const r = await t.attempt('authenticated', user, sql, params);
  return r.ok ? 'ok' : r.error;
}

beforeAll(async () => {
  t = await createTestDb();
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);
  users.driver = await t.createUser('driver', true);
  users.inactive = await t.createUser('fleet_admin', false);

  await t.admin(`insert into public.part_categories (id, name) values ($1, 'Filtros')`, [CATEGORY]);
  await t.admin(`insert into public.units_of_measure (id, code, name) values ($1, 'u', 'Unidad')`, [
    UNIT,
  ]);
  await t.admin(
    `insert into public.vehicle_models (id, brand, model) values ($1, 'Isuzu', 'NPR')`,
    [MODEL],
  );
  await t.admin(
    `insert into public.parts (id, internal_code, name, category_id, unit_id, min_stock)
     values ($1, 'fil  001', 'Filtro', $3, $4, 2), ($2, 'LIBRE-1', 'Libre', $3, $4, 0)`,
    [PART, PART_FREE, CATEGORY, UNIT],
  );
  await t.admin(
    `insert into public.part_compatibility (part_id, vehicle_model_id) values ($1, $2)`,
    [PART, MODEL],
  );
  await t.admin(
    `insert into public.suppliers (id, name, is_active) values ($1, 'Proveedor', true), ($2, 'Apagado', false)`,
    [SUPPLIER, SUPPLIER_OFF],
  );
  await t.admin(
    `insert into public.supplier_branches (id, supplier_id, name, is_active) values
       ($1, $5, 'Centro', true), ($2, $5, 'Norte', true), ($3, $5, 'Cerrada', false),
       ($4, $6, 'Del apagado', true)`,
    [B1, B2, B_OFF, B_OF_OFF_SUPPLIER, SUPPLIER, SUPPLIER_OFF],
  );
  await t.admin(
    `insert into public.salespeople (id, full_name, is_active) values
       ($1, 'Vendedor', true), ($2, 'Nuevo', true), ($3, 'Inactivo', false)`,
    [SP, SP_NEW, SP_OFF],
  );
  await t.admin(
    `insert into public.salesperson_assignments (salesperson_id, branch_id, assigned_from)
     values ($1, $2, public.sv_today() - 30)`,
    [SP, B1],
  );
  await t.admin(
    `insert into public.supplier_parts (supplier_id, part_id, list_price) values ($1, $2, 10)`,
    [SUPPLIER, PART],
  );
  await t.admin(`insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`, [
    FILE_PATH,
  ]);
}, 60_000);

describe('phase B: parts catalog', () => {
  it('internal_code is stored in upper case with single spaces, and unique', async () => {
    const [row] = await t.admin<{ internal_code: string }>(
      `select internal_code from public.parts where id = $1`,
      [PART],
    );
    expect(row?.internal_code).toBe('FIL 001');
    const dup = await errorAs(
      users.admin,
      `insert into public.parts (internal_code, name, category_id, unit_id) values ('fil 001', 'x', $1, $2)`,
      [CATEGORY, UNIT],
    );
    expect(dup).toContain('parts_internal_code_key');
  });

  it('matrix: read everyone; create and edit Admin, Jefatura, Operario; delete Admin and Jefatura', async () => {
    expect(await allowed(`select id from public.parts where id = $1`, [PART])).toEqual(ROLES);
    expect(
      await allowed(
        `insert into public.parts (internal_code, name, category_id, unit_id) values ('NUEVO-1', 'N', $1, $2) returning id`,
        [CATEGORY, UNIT],
      ),
    ).toEqual(ROLES);
    expect(
      await allowed(`update public.parts set min_stock = 5 where id = $1 returning id`, [PART]),
    ).toEqual(ROLES);
    expect(
      await allowed(`delete from public.parts where id = $1 returning id`, [PART_FREE]),
    ).toEqual(['admin', 'manager']);
  });

  it('compatibility: add with parts.create, change with parts.edit, remove with parts.delete', async () => {
    expect(
      await allowed(
        `insert into public.part_compatibility (part_id, vehicle_model_id, year_from) values ($1, $2, 2015) returning part_id`,
        [PART_FREE, MODEL],
      ),
    ).toEqual(ROLES);
    expect(
      await allowed(
        `update public.part_compatibility set year_from = 2018 where part_id = $1 returning part_id`,
        [PART],
      ),
    ).toEqual(ROLES);
    expect(
      await allowed(`delete from public.part_compatibility where part_id = $1 returning part_id`, [
        PART,
      ]),
    ).toEqual(['admin', 'manager']);
    const badYears = await errorAs(
      users.admin,
      `insert into public.part_compatibility (part_id, vehicle_model_id, year_from, year_to) values ($1, $2, 2020, 2010)`,
      [PART_FREE, MODEL],
    );
    expect(badYears).toContain('part_compatibility_years');
  });

  it('part_files: upload into parts/{part_id}/ with files.upload, remove with files.delete', async () => {
    const insert = `insert into public.part_files (part_id, kind, storage_path, file_name, mime_type, size_bytes)
                    values ($1, 'datasheet', $2, 'ficha.pdf', 'application/pdf', 10) returning id`;
    expect(await allowed(insert, [PART, FILE_PATH])).toEqual(ROLES);
    expect(await errorAs(users.admin, insert, [PART, `parts/${PART_FREE}/ficha.pdf`])).toContain(
      'file_path_outside_folder',
    );
    expect(await errorAs(users.admin, insert, [PART, `parts/${PART}/no-subida.pdf`])).toContain(
      'file_not_uploaded',
    );
    // Storage accepts the catalog folder only for an existing part.
    const upload = `insert into storage.objects (bucket_id, name) values ('vehicle-files', $1) returning id`;
    expect(await allowed(upload, [`parts/${PART}/nueva.png`])).toEqual(ROLES);
    expect(await allowed(upload, [`parts/${crypto.randomUUID()}/x.png`])).toEqual([]);
    expect(await allowed(upload, [`parts/${PART}/sub/x.png`])).toEqual([]);
  });

  it('deleting a part file queues its object; is_file_referenced sees part_files', async () => {
    await t.admin(
      `insert into public.part_files (id, part_id, kind, storage_path, file_name, mime_type, size_bytes)
       values ($1, $2, 'photo', $3, 'f.pdf', 'application/pdf', 1)`,
      [crypto.randomUUID(), PART, FILE_PATH],
    );
    const ref = await t.as<{ r: boolean }>(
      'authenticated',
      users.operator,
      `select private.is_file_referenced($1) as r`,
      [FILE_PATH],
    );
    expect(ref[0]?.r).toBe(true);
    const rows = await inTransaction<{ queued: number }>(users.manager, [
      [`delete from public.part_files where storage_path = $1`, [FILE_PATH]],
      [
        `select count(*)::int as queued from public.storage_deletions where storage_path = $1`,
        [FILE_PATH],
      ],
    ]);
    expect(rows[0]?.queued).toBe(1);
  });

  it('the driver, an inactive account and anon get nothing', async () => {
    for (const user of [users.driver, users.inactive]) {
      const r = await t.attempt('authenticated', user, `select id from public.parts`);
      expect(r.ok && r.rows.length).toBe(0);
    }
    const anon = await t.attempt('anon', null, `select id from public.parts`);
    expect(anon.ok).toBe(false);
  });
});

describe('phase B: suppliers (process 8)', () => {
  it('matrix: read everyone; write only Admin and Jefatura (suppliers.manage)', async () => {
    expect(await allowed(`select id from public.suppliers`)).toEqual(ROLES);
    expect(
      await allowed(`insert into public.suppliers (name) values ('Otro') returning id`),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(`update public.suppliers set phone = '1' where id = $1 returning id`, [
        SUPPLIER,
      ]),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(
        `insert into public.supplier_branches (supplier_id, name) values ($1, 'Sur') returning id`,
        [SUPPLIER],
      ),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(`insert into public.salespeople (full_name) values ('X') returning id`),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(
        `insert into public.supplier_parts (supplier_id, part_id) values ($1, $2) returning part_id`,
        [SUPPLIER, PART_FREE],
      ),
    ).toEqual(['admin', 'manager']);
    expect(
      await allowed(`delete from public.supplier_parts where part_id = $1 returning part_id`, [
        PART,
      ]),
    ).toEqual(['admin', 'manager']);
  });

  it('names are unique ignoring case (suppliers, and branches within a supplier)', async () => {
    expect(
      await errorAs(users.admin, `insert into public.suppliers (name) values ('PROVEEDOR')`),
    ).toContain('suppliers_name_key');
    expect(
      await errorAs(
        users.admin,
        `insert into public.supplier_branches (supplier_id, name) values ($1, 'centro')`,
        [SUPPLIER],
      ),
    ).toContain('supplier_branches_name_key');
  });

  it('nobody writes salesperson_assignments directly, not even the Admin', async () => {
    for (const sql of [
      `insert into public.salesperson_assignments (salesperson_id, branch_id, assigned_from) values ('${SP_NEW}', '${B1}', current_date) returning id`,
      `update public.salesperson_assignments set assigned_to = current_date where salesperson_id = '${SP}' returning id`,
      `delete from public.salesperson_assignments where salesperson_id = '${SP}' returning id`,
    ]) {
      expect(await allowed(sql)).toEqual([]);
    }
  });

  it('move_salesperson closes the current assignment the day before and opens the new one', async () => {
    const rows = await inTransaction<{ open: number; closed_on: string; to: string }>(
      users.manager,
      [
        [`select public.move_salesperson($1, $2, public.sv_today())`, [SP, B2]],
        [
          `select (select count(*) from public.salesperson_current_branch c
                   where c.salesperson_id = $1 and c.branch_id = $2)::int as open,
                  (public.sv_today() - 1)::text as to,
                  (select max(a.assigned_to)::text from public.salesperson_assignments a
                   where a.salesperson_id = $1) as closed_on`,
          [SP, B2],
        ],
      ],
    );
    expect(rows[0]?.open).toBe(1);
    expect(rows[0]?.closed_on).toBe(rows[0]?.to);
  });

  it('move_salesperson errors: not_authorized, invalid_salesperson, invalid_branch, already_in_branch, invalid_date', async () => {
    const move = `select public.move_salesperson($1, $2, $3::date)`;
    expect(await errorAs(users.operator, move, [SP, B2, '2099-01-01'])).toContain('not_authorized');
    expect(await errorAs(users.admin, move, [SP_OFF, B2, '2099-01-01'])).toContain(
      'invalid_salesperson',
    );
    expect(await errorAs(users.admin, move, [SP, B_OFF, '2099-01-01'])).toContain('invalid_branch');
    expect(await errorAs(users.admin, move, [SP, B_OF_OFF_SUPPLIER, '2099-01-01'])).toContain(
      'invalid_branch',
    );
    expect(await errorAs(users.admin, move, [SP, B1, '2099-01-01'])).toContain('already_in_branch');
    expect(await errorAs(users.admin, move, [SP, B2, '2000-01-01'])).toContain('invalid_date');
  });

  it('a new salesperson gets the first assignment from move_salesperson', async () => {
    const rows = await inTransaction<{ n: number }>(users.admin, [
      [`select public.move_salesperson($1, $2, public.sv_today())`, [SP_NEW, B1]],
      [
        `select count(*)::int as n from public.salesperson_current_branch where salesperson_id = $1`,
        [SP_NEW],
      ],
    ]);
    expect(rows[0]?.n).toBe(1);
  });

  it('never two current branches, not even for the database owner (exclusion)', async () => {
    await expect(
      t.admin(
        `insert into public.salesperson_assignments (salesperson_id, branch_id, assigned_from)
         values ($1, $2, public.sv_today())`,
        [SP, B2],
      ),
    ).rejects.toThrow(/salesperson_assignments_no_overlap/);
  });

  it('deactivating a salesperson ends the current assignment today; history is kept', async () => {
    const rows = await inTransaction<{ open: number; total: number }>(users.manager, [
      [`update public.salespeople set is_active = false where id = $1`, [SP]],
      [
        `select count(*) filter (where assigned_to is null)::int as open, count(*)::int as total
         from public.salesperson_assignments where salesperson_id = $1`,
        [SP],
      ],
    ]);
    expect(rows[0]).toEqual({ open: 0, total: 1 });
  });

  it('a branch used by an assignment cannot be deleted (in_use)', async () => {
    expect(
      await errorAs(users.admin, `delete from public.supplier_branches where id = $1`, [B1]),
    ).toMatch(/foreign key|violates/);
  });
});

describe('phase B: legacy tables and repeatability', () => {
  it('keeps the per-vehicle tables as *_legacy until the last migration drops them', async () => {
    // Up to phase B: a later migration redefines the capability list, so re-running phase B
    // after it is not a real case.
    const before = await createTestDb({ stopBefore: '20261127140000' });
    const legacy = async (db: TestDb) =>
      (
        await db.admin<{ relname: string }>(
          `select relname from pg_class where relname in ('parts_legacy', 'part_attachments_legacy')
           and relnamespace = 'public'::regnamespace order by 1`,
        )
      ).map((r) => r.relname);
    expect(await legacy(before)).toEqual(['part_attachments_legacy', 'parts_legacy']);
    // Phase B can run again while the legacy tables exist.
    await before.rerunMigrations(['20261127130000']);
    // A legacy attachment object goes to the queue when the last migration drops the tables.
    const vehicle = crypto.randomUUID();
    const part = crypto.randomUUID();
    await before.admin(`insert into public.fleets (id, name, owner_name) values ($1, 'F', 'D')`, [
      vehicle,
    ]);
    await before.admin(`insert into public.vehicle_models (brand, model) values ('X', 'Y')`);
    await before.admin(
      `insert into public.vehicles (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type)
       values ($1, $1, 'L-1', 'L-1', (select id from public.vehicle_models limit 1), 2020, 'truck', 'diesel')`,
      [vehicle],
    );
    await before.admin(
      `insert into public.parts_legacy (id, vehicle_id, name, purchased_from, quantity) values ($1, $2, 'F', 'T', 1)`,
      [part, vehicle],
    );
    const path = `${vehicle}/parts/${part}/f.pdf`;
    await before.admin(
      `insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`,
      [path],
    );
    await before.admin(
      `insert into public.part_attachments_legacy (part_id, kind, storage_path, file_name, mime_type, size_bytes)
       values ($1, 'invoice', $2, 'f.pdf', 'application/pdf', 1)`,
      [part, path],
    );
    await before.runRemainingMigrations();
    expect(await legacy(before)).toEqual([]);
    const queued = await before.admin(
      `select 1 from public.storage_deletions where storage_path = $1`,
      [path],
    );
    expect(queued).toHaveLength(1);
    await before.rerunMigrations(['20261128900000']);
    await before.db.close();
  }, 60_000);

  it('suppliers.manage is in the matrix for Admin and Jefatura only', async () => {
    const rows = await t.admin<{ role: string }>(
      `select role from public.role_capabilities where capability = 'suppliers.manage' order by role`,
    );
    expect(rows.map((r) => r.role)).toEqual(['fleet_admin', 'manager']);
  });
});
