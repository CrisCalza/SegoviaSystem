import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type AttemptResult, type TestDb } from './test-db';

/**
 * Phase A (migrations 20261125140000 catalogs_and_people and 20261125140100
 * vehicles_model_and_drivers): the permission matrix of every new table, view and function by
 * role and operation, the employee hierarchy and account link, process 6 (driver assignments)
 * with its error codes, the brand / model backfill and that both migrations can run again.
 * Every matrix attempt is rolled back, so all cells start from the same fixtures.
 */

type Role = 'admin' | 'manager' | 'operator';
const ROLES: Role[] = ['admin', 'manager', 'operator'];
const ALL: Role[] = ['admin', 'manager', 'operator'];
const ADMIN_MANAGER: Role[] = ['admin', 'manager'];
const NOBODY: Role[] = [];

let t: TestDb;
const users = {} as Record<Role | 'driverUser' | 'inactiveManager', string>;

// Fixtures (created as the owner, committed).
const FLEET = crypto.randomUUID();
const MODEL = crypto.randomUUID(); // used by the vehicles
const MODEL_FREE = crypto.randomUUID(); // used by nothing (deletable)
const V1 = crypto.randomUUID(); // has a current driver (D1)
const V2 = crypto.randomUUID(); // no driver
const V_OOS = crypto.randomUUID(); // out of service
const BOSS = crypto.randomUUID(); // administrator, top of the hierarchy
const MID = crypto.randomUUID(); // mechanic, reports to BOSS
const LOW = crypto.randomUUID(); // mechanic, reports to MID
const D1 = crypto.randomUUID(); // active driver
const D2 = crypto.randomUUID(); // active driver
const D_INACTIVE = crypto.randomUUID(); // inactive driver
const FREE = crypto.randomUUID(); // buyer without references (deletable)
const CATEGORY = crypto.randomUUID();
const UNIT = crypto.randomUUID();
const MTYPE = crypto.randomUUID();

function denied(result: AttemptResult<unknown>): boolean {
  return !result.ok || result.affected === 0;
}

async function allowedRoles(sql: string, params: unknown[] = []): Promise<Role[]> {
  const allowed: Role[] = [];
  for (const role of ROLES) {
    const result = await t.attempt('authenticated', users[role], sql, params);
    if (!denied(result)) allowed.push(role);
  }
  return allowed;
}

async function errorAs(user: string, sql: string, params: unknown[] = []): Promise<string> {
  const result = await t.attempt('authenticated', user, sql, params);
  return result.ok ? 'ok' : result.error;
}

const roleId = async (code: string) =>
  (await t.admin<{ id: string }>(`select id from public.employee_roles where code = $1`, [code]))[0]
    ?.id;

beforeAll(async () => {
  t = await createTestDb();
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);
  users.driverUser = await t.createUser('driver', true);
  users.inactiveManager = await t.createUser('manager', false);

  await t.admin(`insert into public.fleets (id, name, owner_name) values ($1, 'F', 'Dueño')`, [
    FLEET,
  ]);
  await t.admin(
    `insert into public.vehicle_models (id, brand, model) values ($1, 'Isuzu', 'NPR'), ($2, 'Hino', 'Libre')`,
    [MODEL, MODEL_FREE],
  );
  for (const [id, status] of [
    [V1, 'available'],
    [V2, 'in_shop'],
    [V_OOS, 'out_of_service'],
  ] as const) {
    await t.admin(
      `insert into public.vehicles (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type, status)
       values ($1, $2, $3, $3, $4, 2022, 'truck', 'diesel', $5)`,
      [id, FLEET, `A-${id.slice(0, 6)}`, MODEL, status],
    );
  }
  const r = {
    administrator: await roleId('administrator'),
    mechanic: await roleId('mechanic'),
    driver: await roleId('driver'),
    buyer: await roleId('buyer'),
  };
  const employees: Array<[string, string, string | undefined, string | null, boolean]> = [
    [BOSS, 'Jefa', r.administrator, null, true],
    [MID, 'Medio', r.mechanic, BOSS, true],
    [LOW, 'Bajo', r.mechanic, MID, true],
    [D1, 'Piloto Uno', r.driver, BOSS, true],
    [D2, 'Piloto Dos', r.driver, BOSS, true],
    [D_INACTIVE, 'Piloto Inactivo', r.driver, BOSS, false],
    [FREE, 'Comprador Libre', r.buyer, BOSS, true],
  ];
  for (const [id, name, role, supervisor, active] of employees) {
    await t.admin(
      `insert into public.employees (id, full_name, role_id, supervisor_id, is_active) values ($1, $2, $3, $4, $5)`,
      [id, name, role, supervisor, active],
    );
  }
  await t.admin(
    `insert into public.vehicle_drivers (vehicle_id, employee_id, assigned_from)
     values ($1, $2, public.sv_today() - 30)`,
    [V1, D1],
  );
  await t.admin(`insert into public.part_categories (id, name) values ($1, 'Filtros')`, [CATEGORY]);
  await t.admin(`insert into public.units_of_measure (id, code, name) values ($1, 'l', 'Litro')`, [
    UNIT,
  ]);
  await t.admin(
    `insert into public.maintenance_types (id, name, frequency_months) values ($1, 'Cambio de aceite', 3)`,
    [MTYPE],
  );
}, 60_000);

describe('capabilities of phase A', () => {
  it('catalogs.manage and employees.manage belong to Admin and Jefatura only', async () => {
    const rows = await t.admin<{ role: string; capability: string }>(
      `select role, capability from public.role_capabilities
       where capability in ('catalogs.manage', 'employees.manage') order by role, capability`,
    );
    expect(rows).toEqual([
      { role: 'fleet_admin', capability: 'catalogs.manage' },
      { role: 'fleet_admin', capability: 'employees.manage' },
      { role: 'manager', capability: 'catalogs.manage' },
      { role: 'manager', capability: 'employees.manage' },
    ]);
  });
});

describe('permission matrix by role and operation (phase A)', () => {
  const cases: Array<[string, string, unknown[], Role[]]> = [
    // employee_roles: read-only catalog.
    ['employee_roles: read', `select * from public.employee_roles`, [], ALL],
    [
      'employee_roles: create',
      `insert into public.employee_roles (code, name) values ('x', 'X') returning id`,
      [],
      NOBODY,
    ],
    [
      'employee_roles: edit',
      `update public.employee_roles set name = 'X' where code = 'driver' returning id`,
      [],
      NOBODY,
    ],
    [
      'employee_roles: delete',
      `delete from public.employee_roles where code = 'buyer' returning id`,
      [],
      NOBODY,
    ],
    // employees: employees.manage.
    ['employees: read', `select * from public.employees`, [], ALL],
    [
      'employees: create',
      `insert into public.employees (full_name, role_id)
       select 'Nuevo', id from public.employee_roles where code = 'buyer' returning id`,
      [],
      ADMIN_MANAGER,
    ],
    [
      'employees: edit',
      `update public.employees set phone = '0000-0000' where id = $1 returning id`,
      [FREE],
      ADMIN_MANAGER,
    ],
    [
      'employees: deactivate',
      `update public.employees set is_active = false where id = $1 returning id`,
      [FREE],
      ADMIN_MANAGER,
    ],
    [
      'employees: delete',
      `delete from public.employees where id = $1 returning id`,
      [FREE],
      ADMIN_MANAGER,
    ],
    // Catalogs: catalogs.manage.
    ...catalogCases(
      'vehicle_models',
      `(brand, model) values ('Nueva', 'X')`,
      `brand = 'Otra'`,
      MODEL_FREE,
      () => MODEL_FREE,
    ),
    ...catalogCases(
      'part_categories',
      `(name) values ('Frenos X')`,
      `name = 'Filtros X'`,
      CATEGORY,
      () => CATEGORY,
    ),
    ...catalogCases(
      'units_of_measure',
      `(code, name) values ('gal', 'Galón')`,
      `name = 'Litros'`,
      UNIT,
      () => UNIT,
    ),
    ...catalogCases(
      'maintenance_types',
      `(name, frequency_months) values ('Aceite de caja', 12)`,
      `is_active = false`,
      MTYPE,
      () => MTYPE,
    ),
    // vehicle_drivers: read only; changes only through the functions.
    ['vehicle_drivers: read', `select * from public.vehicle_drivers`, [], ALL],
    [
      'vehicle_drivers: create directly',
      `insert into public.vehicle_drivers (vehicle_id, employee_id, assigned_from)
       values ($1, $2, public.sv_today()) returning id`,
      [V2, D2],
      NOBODY,
    ],
    [
      'vehicle_drivers: edit directly',
      `update public.vehicle_drivers set assigned_to = public.sv_today() where vehicle_id = $1 returning id`,
      [V1],
      NOBODY,
    ],
    [
      'vehicle_drivers: delete directly',
      `delete from public.vehicle_drivers where vehicle_id = $1 returning id`,
      [V1],
      NOBODY,
    ],
    ['vehicle_current_driver: read', `select * from public.vehicle_current_driver`, [], ALL],
    // Process 6 functions: vehicles.edit.
    [
      'assign_vehicle_driver',
      `select * from public.assign_vehicle_driver($1, $2, public.sv_today())`,
      [V1, D2],
      ADMIN_MANAGER,
    ],
    ['end_vehicle_driver', `select * from public.end_vehicle_driver($1)`, [V1], ADMIN_MANAGER],
    // Vehicles: model change and fleet move are vehicle edits.
    [
      'vehicles: change model',
      `update public.vehicles set model_id = $2 where id = $1 returning id`,
      [V2, MODEL_FREE],
      ADMIN_MANAGER,
    ],
  ];

  function catalogCases(
    table: string,
    insert: string,
    set: string,
    editId: string,
    deleteId: () => string,
  ): Array<[string, string, unknown[], Role[]]> {
    return [
      [`${table}: read`, `select * from public.${table}`, [], ALL],
      [`${table}: create`, `insert into public.${table} ${insert} returning id`, [], ADMIN_MANAGER],
      [
        `${table}: edit`,
        `update public.${table} set ${set} where id = $1 returning id`,
        [editId],
        ADMIN_MANAGER,
      ],
      [
        `${table}: delete`,
        `delete from public.${table} where id = $1 returning id`,
        [deleteId()],
        ADMIN_MANAGER,
      ],
    ];
  }

  it.each(cases)('%s', async (_label, sql, params, expected) => {
    expect(await allowedRoles(sql, params)).toEqual(expected);
  });

  it('employees.profile_id: only users.manage (Admin), even for Jefatura with employees.manage', async () => {
    const link = `update public.employees set profile_id = $2 where id = $1 returning id`;
    expect(await allowedRoles(link, [FREE, users.operator])).toEqual(['admin']);
    expect(await errorAs(users.manager, link, [FREE, users.operator])).toMatch(/not_authorized/);
    const createLinked = `insert into public.employees (full_name, role_id, profile_id)
       select 'Con cuenta', id, $1 from public.employee_roles where code = 'buyer' returning id`;
    expect(await allowedRoles(createLinked, [users.operator])).toEqual(['admin']);
    // Unrelated edits by Jefatura leave a linked employee alone.
    await t.admin(`update public.employees set profile_id = $2 where id = $1`, [MID, users.admin]);
    expect(
      await allowedRoles(`update public.employees set phone = '1' where id = $1 returning id`, [
        MID,
      ]),
    ).toEqual(ADMIN_MANAGER);
    await t.admin(`update public.employees set profile_id = null where id = $1`, [MID]);
  });

  it('reserved and inactive accounts get nothing, and anon has no access at all', async () => {
    for (const user of [users.driverUser, users.inactiveManager]) {
      for (const table of [
        'employee_roles',
        'employees',
        'vehicle_models',
        'part_categories',
        'units_of_measure',
        'maintenance_types',
        'vehicle_drivers',
        'vehicle_current_driver',
      ]) {
        expect(await t.as('authenticated', user, `select * from public.${table}`)).toEqual([]);
      }
      expect(
        await errorAs(user, `select public.assign_vehicle_driver($1, $2, public.sv_today())`, [
          V2,
          D2,
        ]),
      ).toMatch(/not_authorized/);
      expect(await errorAs(user, `select public.end_vehicle_driver($1)`, [V1])).toMatch(
        /not_authorized/,
      );
    }
    const anon = await t.attempt('anon', null, `select * from public.employees`);
    expect(anon.ok ? 'read' : anon.error).toMatch(/permission denied/);
    const anonFn = await t.attempt('anon', null, `select public.end_vehicle_driver($1)`, [V1]);
    expect(anonFn.ok ? 'ran' : anonFn.error).toMatch(/permission denied/);
  });
});

describe('employees: hierarchy without cycles', () => {
  const setSupervisor = (id: string, supervisor: string) =>
    t.attempt(
      'authenticated',
      users.manager,
      `update public.employees set supervisor_id = $2 where id = $1 returning id`,
      [id, supervisor],
    );

  it('refuses the employee as its own supervisor (the trigger answers before the check)', async () => {
    const result = await setSupervisor(BOSS, BOSS);
    expect(result.ok ? 'ok' : result.error).toMatch(/supervisor_cycle/);
  });

  it('refuses a direct and an indirect cycle (supervisor_cycle)', async () => {
    for (const subordinate of [MID, LOW]) {
      const result = await setSupervisor(BOSS, subordinate);
      expect(result.ok ? 'ok' : result.error).toMatch(/supervisor_cycle/);
    }
  });

  it('accepts a supervisor outside the chain', async () => {
    expect((await setSupervisor(LOW, BOSS)).ok).toBe(true);
  });

  it('an employee with driver assignments cannot be deleted (RESTRICT)', async () => {
    const result = await t.attempt(
      'authenticated',
      users.admin,
      `delete from public.employees where id = $1`,
      [D1],
    );
    expect(result.ok ? 'ok' : result.error).toMatch(/foreign key/);
  });
});

describe('catalogs', () => {
  it('names are unique ignoring case; a model in use cannot be deleted', async () => {
    const dupModel = await t.attempt(
      'authenticated',
      users.manager,
      `insert into public.vehicle_models (brand, model) values ('ISUZU', 'npr')`,
    );
    expect(dupModel.ok ? 'ok' : dupModel.error).toMatch(/vehicle_models_brand_model_key/);
    const dupCategory = await t.attempt(
      'authenticated',
      users.manager,
      `insert into public.part_categories (name) values ('FILTROS')`,
    );
    expect(dupCategory.ok ? 'ok' : dupCategory.error).toMatch(/part_categories_name_key/);
    const inUse = await t.attempt(
      'authenticated',
      users.admin,
      `delete from public.vehicle_models where id = $1`,
      [MODEL],
    );
    expect(inUse.ok ? 'ok' : inUse.error).toMatch(/foreign key/);
  });

  it('maintenance frequency is 1 to 24 months or none', async () => {
    for (const months of [0, 25]) {
      const result = await t.attempt(
        'authenticated',
        users.admin,
        `insert into public.maintenance_types (name, frequency_months) values ('X', $1)`,
        [months],
      );
      expect(result.ok ? 'ok' : result.error).toMatch(/check/);
    }
  });
});

describe('process 6: driver assignments', () => {
  const assign = (vehicle: string, employee: string, from: string, user = users.manager) =>
    errorAs(user, `select * from public.assign_vehicle_driver($1, $2, ${from})`, [
      vehicle,
      employee,
    ]);

  it('assigning a new driver closes the previous assignment the day before', async () => {
    const rows = await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.manager]);
      await tx.exec(`set local role authenticated`);
      await tx.query(`select public.assign_vehicle_driver($1, $2, public.sv_today() - 5)`, [
        V1,
        D2,
      ]);
      const history = await tx.query<{
        employee_id: string;
        closes_day_before: boolean;
        open: boolean;
      }>(
        `select employee_id, assigned_to = public.sv_today() - 6 as closes_day_before,
                assigned_to is null as open
         from public.vehicle_drivers where vehicle_id = $1 order by assigned_from`,
        [V1],
      );
      const current = await tx.query<{ employee_id: string }>(
        `select employee_id from public.vehicle_current_driver where vehicle_id = $1`,
        [V1],
      );
      await tx.rollback();
      return { history: history.rows, current: current.rows };
    });
    expect(rows.history).toEqual([
      { employee_id: D1, closes_day_before: true, open: false },
      { employee_id: D2, closes_day_before: null, open: true },
    ]);
    expect(rows.current).toEqual([{ employee_id: D2 }]);
  });

  it('refuses an employee who is not an active driver (invalid_driver)', async () => {
    expect(await assign(V2, MID, 'public.sv_today()')).toMatch(/invalid_driver/);
    expect(await assign(V2, D_INACTIVE, 'public.sv_today()')).toMatch(/invalid_driver/);
  });

  it('refuses a vehicle out of service (vehicle_out_of_service)', async () => {
    expect(await assign(V_OOS, D2, 'public.sv_today()')).toMatch(/vehicle_out_of_service/);
  });

  it('refuses future dates and dates not after the latest assignment (invalid_date)', async () => {
    expect(await assign(V2, D2, 'public.sv_today() + 1')).toMatch(/invalid_date/);
    expect(await assign(V1, D2, 'public.sv_today() - 30')).toMatch(/invalid_date/);
    expect(await assign(V1, D2, 'public.sv_today() - 31')).toMatch(/invalid_date/);
    expect(await assign(V2, D2, 'null')).toMatch(/invalid_date/);
  });

  it('refuses the current driver again (already_assigned)', async () => {
    expect(await assign(V1, D1, 'public.sv_today()')).toMatch(/already_assigned/);
  });

  it('a driver can have two current vehicles', async () => {
    const result = await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.admin]);
      await tx.exec(`set local role authenticated`);
      await tx.query(`select public.assign_vehicle_driver($1, $2, public.sv_today())`, [V2, D1]);
      const current = await tx.query<{ n: number }>(
        `select count(*)::int as n from public.vehicle_current_driver where employee_id = $1`,
        [D1],
      );
      await tx.rollback();
      return current.rows[0]?.n;
    });
    expect(result).toBe(2);
  });

  it('two overlapping assignments are impossible, even for the database owner', async () => {
    const overlap = await t
      .admin(
        `insert into public.vehicle_drivers (vehicle_id, employee_id, assigned_from, assigned_to)
         values ($1, $2, public.sv_today() - 40, public.sv_today() - 20)`,
        [V1, D2],
      )
      .then(
        () => 'inserted',
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
      );
    expect(overlap).toMatch(/vehicle_drivers_no_overlap/);
    const notDriver = await t
      .admin(
        `insert into public.vehicle_drivers (vehicle_id, employee_id, assigned_from)
         values ($1, $2, public.sv_today())`,
        [V2, MID],
      )
      .then(
        () => 'inserted',
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
      );
    expect(notDriver).toMatch(/invalid_driver/);
  });

  it('end_vehicle_driver sets assigned_to to today; without a current one: no_active_assignment', async () => {
    const ended = await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.manager]);
      await tx.exec(`set local role authenticated`);
      const row = await tx.query<{ today: boolean }>(
        `select assigned_to = public.sv_today() as today from public.end_vehicle_driver($1)`,
        [V1],
      );
      await tx.rollback();
      return row.rows[0]?.today;
    });
    expect(ended).toBe(true);
    expect(await errorAs(users.manager, `select public.end_vehicle_driver($1)`, [V2])).toMatch(
      /no_active_assignment/,
    );
  });

  it('deleting a vehicle removes its assignments (cascade until phase E)', async () => {
    const left = await t.db.transaction(async (tx) => {
      await tx.query(`delete from public.vehicles where id = $1`, [V1]);
      const rows = await tx.query(`select 1 from public.vehicle_drivers where vehicle_id = $1`, [
        V1,
      ]);
      await tx.rollback();
      return rows.rows.length;
    });
    expect(left).toBe(0);
  });
});

describe('migration of brand and model', () => {
  it('creates one model per distinct pair (ignoring case and spaces), links every vehicle and drops the columns', async () => {
    const db = await createTestDb({ stopBefore: '20261125140000' });
    await db.admin(`insert into public.fleets (id, name, owner_name) values ($1, 'F', 'D')`, [
      FLEET,
    ]);
    const pairs = [
      ['Isuzu', 'NPR'],
      ['ISUZU', 'npr'],
      [' Isuzu ', 'NPR'],
      ['Hino', 'Serie 300'],
    ];
    for (const [i, [brand, model]] of pairs.entries()) {
      await db.admin(
        `insert into public.vehicles (fleet_id, internal_code, plate, brand, model, year, type, fuel_type, is_demo)
         values ($1, $2, $2, $3, $4, 2020, 'truck', 'diesel', true)`,
        [FLEET, `M-${i}`, brand, model],
      );
    }
    // Up to phase A: later migrations redefine the capability list, so re-running phase A
    // after them is not a real case.
    await db.runRemainingMigrations('20261127130000');

    const models = await db.admin<{ brand: string; model: string }>(
      `select brand, model from public.vehicle_models order by lower(brand)`,
    );
    expect(models).toHaveLength(2);
    expect(models.map((m) => m.brand.toLowerCase())).toEqual(['hino', 'isuzu']);
    const unlinked = await db.admin(`select 1 from public.vehicles where model_id is null`);
    expect(unlinked).toEqual([]);
    const columns = await db.admin<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'vehicles' and column_name in ('brand', 'model', 'model_id')`,
    );
    expect(columns.map((c) => c.column_name)).toEqual(['model_id']);

    // Both phase A migrations are safe to run again.
    await db.rerunMigrations(['20261125140000', '20261125140100']);
    expect(await db.admin(`select 1 from public.vehicle_models`)).toHaveLength(2);
    expect(
      await db.admin(`select 1 from public.role_capabilities where capability = 'catalogs.manage'`),
    ).toHaveLength(2);
    await db.db.close();
  }, 60_000);
});
