import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, migrationNames, type TestDb } from './test-db';

/**
 * Runs every migration and the seed on an in-process PostgreSQL (PGlite) with Supabase
 * stubs, then checks the rules of docs/data-model.md: constraints, triggers, RPCs, views,
 * RLS for each role and the storage policies.
 */

const FLEET_1 = '10000000-0000-4000-8000-000000000001';
const FLEET_2 = '10000000-0000-4000-8000-000000000002';
const VEH_1_01 = '20000000-0000-4000-8000-000000000001';
const VEH_1_02 = '20000000-0000-4000-8000-000000000002';

const TABLES = [
  'profiles',
  'fleets',
  'vehicles',
  'vehicle_photos',
  'maintenances',
  'storage_deletions',
  'role_capabilities',
  'role_changes',
  'employee_roles',
  'employees',
  'vehicle_models',
  'part_categories',
  'units_of_measure',
  'maintenance_types',
  'vehicle_drivers',
  // Phase B.
  'parts',
  'part_files',
  'part_compatibility',
  'suppliers',
  'supplier_branches',
  'salespeople',
  'salesperson_assignments',
  'supplier_parts',
  // Phase C.
  'purchase_orders',
  'purchase_order_items',
  'purchase_order_files',
  'inventory_movements',
  // Phase D.
  'diagnoses',
  'diagnosis_items',
  'work_orders',
  'work_order_items',
  // Phase E.
  'maintenance_type_parts',
  'audit_log',
];
const VIEWS = [
  'fleets_with_stats',
  'vehicle_next_maintenance',
  'fleet_maintenance_alerts',
  'vehicle_current_driver',
  'salesperson_current_branch',
  'inventory_stock',
  'purchase_order_totals',
  'part_last_purchase_price',
  'work_order_totals',
  'vehicle_part_history',
];

let t: TestDb;
let admin: string;
let driver: string;
let inactiveAdmin: string;

async function errorOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return 'no error';
}

beforeAll(async () => {
  t = await createTestDb({ seed: true });
  admin = await t.createUser('fleet_admin', true);
  driver = await t.createUser('driver', true);
  inactiveAdmin = await t.createUser('fleet_admin', false);
}, 60_000);

describe('migrations and seed', () => {
  it('have timestamped names, in order', () => {
    const names = migrationNames();
    expect(names.length).toBeGreaterThanOrEqual(4);
    for (const name of names) expect(name).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it('enable RLS on every table and give anon no privileges at all', async () => {
    const rls = await t.admin<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'`,
    );
    expect(rls.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    expect(rls.every((r) => r.relrowsecurity)).toBe(true);

    const anonGrants = await t.admin(
      `select table_name, privilege_type from information_schema.role_table_grants
       where grantee in ('anon', 'PUBLIC') and table_schema = 'public'`,
    );
    expect(anonGrants).toEqual([]);

    const anonFunctions = await t.admin<{ proname: string }>(
      `select p.proname from pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and (has_function_privilege('anon', p.oid, 'execute'))`,
    );
    expect(anonFunctions).toEqual([]);
  });

  it('revokes rls_auto_enable() and leaves no SECURITY DEFINER function callable by anon', async () => {
    // Same shape as the function Supabase creates for "automatic RLS": SECURITY DEFINER
    // and callable by anon / authenticated, created before our migrations.
    const db = await createTestDb({
      beforeMigrations: `
        create function public.rls_auto_enable() returns void
        language plpgsql security definer set search_path = '' as $$ begin end; $$;
        grant execute on function public.rls_auto_enable() to public, anon, authenticated;
      `,
    });
    const definer = await db.admin<{ proname: string; anon: boolean; authenticated: boolean }>(
      `select p.proname,
              has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as authenticated
       from pg_proc p
       where p.pronamespace = 'public'::regnamespace and p.prosecdef
       order by p.proname`,
    );
    expect(definer.map((f) => f.proname)).toContain('rls_auto_enable');
    expect(definer.filter((f) => f.anon)).toEqual([]);
    expect(definer.find((f) => f.proname === 'rls_auto_enable')?.authenticated).toBe(false);
    // The SECURITY DEFINER functions signed-in users may call: the capability checks and
    // user management (each one checks users.manage itself), and the driver assignments of
    // process 6 (each one checks vehicles.edit). is_fleet_admin is informational.
    expect(definer.filter((f) => f.authenticated).map((f) => f.proname)).toEqual([
      'adjust_inventory',
      'approve_diagnosis',
      'assign_role',
      'assign_vehicle_driver',
      'close_work_order',
      'create_work_order_for_maintenance',
      'end_vehicle_driver',
      'has_capability',
      'is_fleet_admin',
      'list_users',
      'move_salesperson',
      'my_capabilities',
      'receive_purchase_order',
      'reject_diagnosis',
      'set_user_active',
    ]);
    // Helpers in the private schema (not exposed by the API): the odometer bump and the file-reference check.
    const privateDefiners = await db.admin<{ proname: string }>(
      `select p.proname from pg_proc p
       where p.pronamespace = 'private'::regnamespace and p.prosecdef order by p.proname`,
    );
    expect(privateDefiners.map((f) => f.proname)).toEqual([
      'audit_row',
      'bump_vehicle_odometer',
      'buy_shortages',
      'is_file_referenced',
      'vehicle_has_history',
    ]);
    await db.db.close();
    // Builds a second database from scratch: as slow as beforeAll.
  }, 60_000);

  it('loads the mock content: 2 real fleets, 19 + 6 demo vehicles, parts and maintenances', async () => {
    const fleets = await t.admin<{ name: string; vehicle_count: number }>(
      `select name, vehicle_count from public.fleets_with_stats order by name`,
    );
    expect(fleets).toEqual([
      { name: 'Flota 1', vehicle_count: 19 },
      { name: 'Flota 2', vehicle_count: 6 },
    ]);
    const [counts] = await t.admin<{
      demo: number;
      total: number;
      parts: number;
      suppliers: number;
      branches: number;
      current: number;
      mnt: number;
    }>(
      `select (select count(*) from public.vehicles where is_demo)::int as demo,
              (select count(*) from public.vehicles)::int as total,
              (select count(*) from public.parts)::int as parts,
              (select count(*) from public.suppliers)::int as suppliers,
              (select count(*) from public.supplier_branches)::int as branches,
              (select count(*) from public.salesperson_current_branch)::int as current,
              (select count(*) from public.maintenances)::int as mnt`,
    );
    expect(counts).toMatchObject({
      demo: 25,
      total: 25,
      parts: 40,
      suppliers: 3,
      branches: 6,
      current: 6,
    });
    expect(counts?.mnt).toBeGreaterThan(25);
  });

  it('computes fleet alerts like the mock: Flota 1 with 2 overdue and 3 due soon, Flota 2 clear', async () => {
    const alerts = await t.as<{ fleet_id: string; overdue_count: number; due_soon_count: number }>(
      'authenticated',
      admin,
      `select * from public.fleet_maintenance_alerts order by fleet_id`,
    );
    expect(alerts).toEqual([
      { fleet_id: FLEET_1, overdue_count: 2, due_soon_count: 3 },
      { fleet_id: FLEET_2, overdue_count: 0, due_soon_count: 0 },
    ]);
    const [next] = await t.as<{ state: string; days_until: number }>(
      'authenticated',
      admin,
      `select state, days_until from public.vehicle_next_maintenance where vehicle_id = $1`,
      [VEH_1_02],
    );
    expect(next).toEqual({ state: 'overdue', days_until: -9 });
  });
});

describe('row level security', () => {
  it('anon is denied on every table and view', async () => {
    for (const name of [...TABLES, ...VIEWS]) {
      expect(await errorOf(t.as('anon', null, `select * from public.${name}`))).toMatch(
        /permission denied/,
      );
    }
  });

  it('driver and inactive admin read nothing and cannot write', async () => {
    for (const user of [driver, inactiveAdmin]) {
      for (const name of ['fleets', 'vehicles', 'parts', 'maintenances', 'vehicle_photos']) {
        expect(await t.as('authenticated', user, `select * from public.${name}`)).toEqual([]);
      }
      for (const view of VIEWS) {
        expect(await t.as('authenticated', user, `select * from public.${view}`)).toEqual([]);
      }
      expect(
        await errorOf(
          t.as(
            'authenticated',
            user,
            `insert into public.fleets (name, owner_name) values ('X', 'Y')`,
          ),
        ),
      ).toMatch(/row-level security/);
      const updated = await t.as(
        'authenticated',
        user,
        `update public.fleets set name = 'X' returning id`,
      );
      expect(updated).toEqual([]);
    }
  });

  it('each user reads only their own profile and nobody writes profiles directly', async () => {
    for (const user of [driver, admin]) {
      const own = await t.as<{ id: string }>(
        'authenticated',
        user,
        `select id from public.profiles`,
      );
      expect(own.map((p) => p.id)).toEqual([user]);
      expect(
        await errorOf(
          t.as(
            'authenticated',
            user,
            `update public.profiles set role = 'fleet_admin' returning id`,
          ),
        ),
      ).toMatch(/permission denied/);
      expect(
        await errorOf(
          t.as('authenticated', user, `delete from public.profiles where id = $1`, [user]),
        ),
      ).toMatch(/permission denied/);
    }
    // An admin sees everybody through list_users().
    expect(await t.as('authenticated', admin, `select * from public.list_users()`)).toHaveLength(3);
  });

  it('every RPC denies non-admins', async () => {
    const calls = [
      `select public.complete_maintenance(gen_random_uuid(), public.sv_today())`,
      `select public.set_primary_vehicle_photo(gen_random_uuid())`,
      `select public.remove_vehicle_photo(gen_random_uuid())`,
      `select public.delete_demo_vehicles()`,
      `select public.demo_vehicle_count()`,
    ];
    for (const call of calls) {
      for (const user of [driver, inactiveAdmin]) {
        expect(await errorOf(t.as('authenticated', user, call))).toMatch(/not_authorized/);
      }
      expect(await errorOf(t.as('anon', null, call))).toMatch(/permission denied/);
    }
  });

  it('new auth users get an inactive observer profile', async () => {
    const id = crypto.randomUUID();
    await t.admin(`insert into auth.users (id, email) values ($1, 'nuevo@test.local')`, [id]);
    const [profile] = await t.admin(
      `select full_name, role, is_active from public.profiles where id = $1`,
      [id],
    );
    expect(profile).toEqual({ full_name: 'nuevo', role: 'observer', is_active: false });
  });
});

describe('fleet admin rules', () => {
  const asAdmin = <T>(sql: string, params: unknown[] = []) =>
    t.as<T>('authenticated', admin, sql, params);

  it('normalizes and enforces unique plate and internal code across fleets', async () => {
    const [v] = await asAdmin<{ plate: string; internal_code: string }>(
      `insert into public.vehicles (fleet_id, internal_code, plate, model_id, year, type, fuel_type)
       values ($1, ' t-  900 ', ' c-  777001 ', (select id from public.vehicle_models order by brand, model limit 1), 2022, 'truck', 'diesel')
       returning plate, internal_code`,
      [FLEET_2],
    );
    expect(v).toEqual({ plate: 'C- 777001', internal_code: 'T- 900' });
    expect(
      await errorOf(
        asAdmin(
          `insert into public.vehicles (fleet_id, internal_code, plate, model_id, year, type, fuel_type)
           values ($1, 'T- 900', 'OTRA-1', (select id from public.vehicle_models order by brand, model limit 1), 2022, 'truck', 'diesel')`,
          [FLEET_1],
        ),
      ),
    ).toMatch(/vehicles_internal_code_key/);
  });

  it('refuses to delete a fleet with vehicles (restrict)', async () => {
    expect(await errorOf(asAdmin(`delete from public.fleets where id = $1`, [FLEET_1]))).toMatch(
      /foreign key/,
    );
  });

  it('checks minimum stock, list prices and recurrence', async () => {
    const [category] = await asAdmin<{ id: string }>(
      `select id from public.part_categories limit 1`,
    );
    const [unit] = await asAdmin<{ id: string }>(`select id from public.units_of_measure limit 1`);
    const part = (minStock: string) =>
      asAdmin(
        `insert into public.parts (internal_code, name, category_id, unit_id, min_stock)
         values ('CHK-' || $3, 'Filtro', $1, $2, ${minStock})`,
        [category?.id, unit?.id, minStock.replace(/[^0-9]/g, 'x')],
      );
    expect(await errorOf(part('-1'))).toMatch(/check constraint/);
    await part('4.5');
    const [{ min_stock }] = (await asAdmin<{ min_stock: string }>(
      `select min_stock from public.parts where min_stock = 4.5`,
    )) as [{ min_stock: string }];
    expect(Number(min_stock)).toBe(4.5);

    const mnt = (unit: string, every: string) =>
      asAdmin(
        `insert into public.maintenances (vehicle_id, title, scheduled_on, recurrence_unit, recurrence_every)
         values ($1, 'X', public.sv_today(), ${unit}, ${every})`,
        [VEH_1_01],
      );
    expect(await errorOf(mnt(`'months'`, '25'))).toMatch(/check constraint/);
    expect(await errorOf(mnt(`'months'`, 'null'))).toMatch(/check constraint/);
    expect(await errorOf(mnt(`'km'`, '5000'))).toMatch(/check constraint/);
    await mnt('null', 'null');
  });

  it('complete_maintenance: marks done, schedules the next one and raises the odometer', async () => {
    const [scheduled] = await asAdmin<{ id: string; series_id: string }>(
      `select id, series_id from public.maintenances
       where vehicle_id = $1 and status = 'scheduled' and recurrence_unit = 'months'`,
      [VEH_1_01],
    );
    const [{ mileage_km: before }] = (await asAdmin<{ mileage_km: number }>(
      `select mileage_km from public.vehicles where id = $1`,
      [VEH_1_01],
    )) as [{ mileage_km: number }];

    const [{ result }] = (await asAdmin<{ result: Record<string, unknown> }>(
      `select public.complete_maintenance($1, public.sv_today(), $2, 120.5, ' Listo ',
                                          public.sv_today() + 90) as result`,
      [scheduled?.id, before + 1000],
    )) as [{ result: Record<string, unknown> }];
    expect(result.maintenance_id).toBe(scheduled?.id);
    expect(result.odometer).toEqual({ previous_km: before, new_km: before + 1000 });

    const [next] = await asAdmin<{ series_id: string; status: string; notes: string | null }>(
      `select series_id, status, notes from public.maintenances where id = $1`,
      [result.next_id],
    );
    expect(next).toEqual({ series_id: scheduled?.series_id, status: 'scheduled', notes: null });

    // Done ones cannot change or be completed again.
    expect(
      await errorOf(
        asAdmin(`update public.maintenances set title = 'X' where id = $1`, [scheduled?.id]),
      ),
    ).toMatch(/maintenance_not_scheduled/);
    expect(
      await errorOf(
        asAdmin(`select public.complete_maintenance($1, public.sv_today())`, [scheduled?.id]),
      ),
    ).toMatch(/maintenance_not_scheduled/);
    // A lower mileage does not lower the odometer.
    const [{ result: second }] = (await asAdmin<{ result: Record<string, unknown> }>(
      `select public.complete_maintenance($1, public.sv_today(), 10) as result`,
      [result.next_id],
    )) as [{ result: Record<string, unknown> }];
    expect(second.odometer).toBeNull();
  });

  it('photos: first is primary, max 12, set and reassign the primary one', async () => {
    // Rows can only point to uploaded objects.
    for (let n = 1; n <= 13; n++) {
      await asAdmin(`insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`, [
        `${VEH_1_02}/photos/${n}.jpg`,
      ]);
    }
    const add = (n: number) =>
      asAdmin<{ id: string; is_primary: boolean }>(
        `insert into public.vehicle_photos (vehicle_id, storage_path, file_name, mime_type, size_bytes)
         values ($1::uuid, $1::text || '/photos/' || $2::text || '.jpg', $2::text || '.jpg', 'image/jpeg', 100)
         returning id, is_primary`,
        [VEH_1_02, String(n)],
      );
    const first = (await add(1))[0];
    const second = (await add(2))[0];
    expect(first?.is_primary).toBe(true);
    expect(second?.is_primary).toBe(false);
    for (let n = 3; n <= 12; n++) await add(n);
    expect(await errorOf(add(13))).toMatch(/photo_limit/);

    await asAdmin(`select public.set_primary_vehicle_photo($1)`, [second?.id]);
    const primaries = await asAdmin<{ id: string }>(
      `select id from public.vehicle_photos where vehicle_id = $1 and is_primary`,
      [VEH_1_02],
    );
    expect(primaries.map((p) => p.id)).toEqual([second?.id]);

    const [{ path }] = (await asAdmin<{ path: string }>(
      `select public.remove_vehicle_photo($1) as path`,
      [second?.id],
    )) as [{ path: string }];
    expect(path).toBe(`${VEH_1_02}/photos/2.jpg`);
    const [{ id: newPrimary }] = (await asAdmin<{ id: string }>(
      `select id from public.vehicle_photos where vehicle_id = $1 and is_primary`,
      [VEH_1_02],
    )) as [{ id: string }];
    expect(newPrimary).toBe(first?.id);
  });

  it('queues every file of a deleted vehicle (card, plate, photos) for Storage', async () => {
    await t.admin(`delete from public.storage_deletions`);
    const objects = [
      `${VEH_1_02}/circulation-card/a.pdf`,
      `${VEH_1_02}/plate/p.png`,
      `${VEH_1_02}/plate/p2.png`,
    ];
    for (const name of objects) {
      await asAdmin(`insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`, [
        name,
      ]);
    }
    await asAdmin(
      `update public.vehicles set
         circulation_card_path = id::text || '/circulation-card/a.pdf', circulation_card_file_name = 'a.pdf',
         circulation_card_mime_type = 'application/pdf', circulation_card_size_bytes = 10,
         circulation_card_uploaded_at = now(),
         plate_image_path = id::text || '/plate/p.png', plate_image_file_name = 'p.png',
         plate_image_mime_type = 'image/png', plate_image_size_bytes = 10, plate_image_uploaded_at = now()
       where id = $1`,
      [VEH_1_02],
    );
    // Replacing the plate photo queues the old object.
    await asAdmin(
      `update public.vehicles set plate_image_path = id::text || '/plate/p2.png' where id = $1`,
      [VEH_1_02],
    );

    await asAdmin(`delete from public.vehicles where id = $1`, [VEH_1_02]);
    const queued = await asAdmin<{ storage_path: string }>(
      `select storage_path from public.storage_deletions order by storage_path`,
    );
    const paths = queued.map((q) => q.storage_path);
    expect(paths).toContain(`${VEH_1_02}/circulation-card/a.pdf`);
    expect(paths).toContain(`${VEH_1_02}/plate/p.png`);
    expect(paths).toContain(`${VEH_1_02}/plate/p2.png`);
    expect(paths.filter((p) => p.includes('/photos/'))).toHaveLength(11);
    expect(
      await asAdmin(`select 1 from public.maintenances where vehicle_id = $1`, [VEH_1_02]),
    ).toEqual([]);

    // The queue is invisible to other roles.
    expect(await t.as('authenticated', driver, `select * from public.storage_deletions`)).toEqual(
      [],
    );
  });

  it('delete_demo_vehicles removes only sample vehicles and keeps the fleets', async () => {
    const [{ count }] = (await asAdmin<{ count: number }>(
      `select public.demo_vehicle_count() as count`,
    )) as [{ count: number }];
    expect(count).toBe(24); // one was deleted above
    const [{ deleted }] = (await asAdmin<{ deleted: number }>(
      `select public.delete_demo_vehicles() as deleted`,
    )) as [{ deleted: number }];
    expect(deleted).toBe(24);
    const left = await asAdmin<{ plate: string }>(`select plate from public.vehicles`);
    expect(left).toEqual([{ plate: 'C- 777001' }]); // the non-demo vehicle created above
    expect(await asAdmin(`select id from public.fleets`)).toHaveLength(2);
    // The parts catalog does not depend on vehicles: it stays.
    expect((await asAdmin(`select id from public.parts`)).length).toBeGreaterThan(0);
  });
});

describe('storage policies (vehicle-files)', () => {
  it('creates a private bucket of 10 MB for JPG, PNG, WEBP and PDF', async () => {
    const [bucket] = await t.admin(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'vehicle-files'`,
    );
    expect(bucket).toEqual({
      public: false,
      file_size_limit: 10485760,
      allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    });
  });

  it('only an active admin can upload, to a valid folder of an existing vehicle', async () => {
    const [{ id: vehicleId }] = (await t.admin<{ id: string }>(
      `select id from public.vehicles limit 1`,
    )) as [{ id: string }];
    const upload = (role: 'anon' | 'authenticated', user: string | null, name: string) =>
      t.as(
        role,
        user,
        `insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`,
        [name],
      );

    await upload('authenticated', admin, `${vehicleId}/photos/a.jpg`);
    await upload('authenticated', admin, `${vehicleId}/circulation-card/c.pdf`);
    expect(await errorOf(upload('authenticated', admin, `${vehicleId}/otra/a.jpg`))).toMatch(
      /row-level security/,
    );
    expect(
      await errorOf(upload('authenticated', admin, `${crypto.randomUUID()}/photos/a.jpg`)),
    ).toMatch(/row-level security/);
    for (const user of [driver, inactiveAdmin]) {
      expect(await errorOf(upload('authenticated', user, `${vehicleId}/photos/b.jpg`))).toMatch(
        /row-level security/,
      );
      expect(await t.as('authenticated', user, `select * from storage.objects`)).toEqual([]);
    }
    expect(await errorOf(upload('anon', null, `${vehicleId}/photos/b.jpg`))).toMatch(
      /row-level security/,
    );
    const names = await t.as<{ name: string }>(
      'authenticated',
      admin,
      `select name from storage.objects where name in ($1, $2)`,
      [`${vehicleId}/photos/a.jpg`, `${vehicleId}/circulation-card/c.pdf`],
    );
    expect(names).toHaveLength(2);
  });
});
