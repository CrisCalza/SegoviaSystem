import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, SUPABASE_DEFAULT_PRIVILEGES, type TestDb } from './test-db';

/**
 * Security invariants that every migration, in every phase, must keep. They run on the whole
 * migration folder with Supabase's default privileges in place (a forgotten REVOKE leaks there),
 * so a new table, view or function that breaks a rule fails here before it reaches TSGDEV.
 */

const ALLOWED_FILE = import.meta.glob<{ functions: string[] }>(
  '../../../../../supabase/tests/allowed-functions.json',
  { import: 'default', eager: true },
);
const ALLOWED = Object.values(ALLOWED_FILE)[0]?.functions ?? [];

/** Tables that are only ever appended to: nobody may update or delete their rows. */
const APPEND_ONLY_TABLES = ['inventory_movements', 'audit_log'];

const SCHEMAS = `('public', 'private')`;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb({ beforeMigrations: SUPABASE_DEFAULT_PRIVILEGES });
}, 60_000);

describe('security invariants (all migrations)', () => {
  it('every table in public and private has row level security', async () => {
    const rows = await t.admin<{ name: string }>(`
      select n.nspname || '.' || c.relname as name
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ${SCHEMAS} and c.relkind in ('r', 'p') and not c.relrowsecurity
      order by 1`);
    expect(rows.map((r) => r.name)).toEqual([]);
  });

  it('every view runs with the privileges of the caller (security_invoker)', async () => {
    const rows = await t.admin<{ name: string }>(`
      select n.nspname || '.' || c.relname as name
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ${SCHEMAS} and c.relkind in ('v', 'm')
        and not coalesce('security_invoker=true' = any (c.reloptions), false)
      order by 1`);
    expect(rows.map((r) => r.name)).toEqual([]);
  });

  it('anon and PUBLIC have no privilege on tables, views or sequences', async () => {
    const rows = await t.admin<{ name: string; grantee: string; privilege: string }>(`
      select n.nspname || '.' || c.relname as name,
             case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as grantee,
             a.privilege_type as privilege
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(c.relacl) a
      where n.nspname in ${SCHEMAS} and c.relkind in ('r', 'p', 'v', 'm', 'S')
        and (a.grantee = 0 or a.grantee = 'anon'::regrole)
      order by 1, 2, 3`);
    expect(rows).toEqual([]);
  });

  it('anon and PUBLIC have no column privileges either', async () => {
    const rows = await t.admin<{ name: string }>(`
      select n.nspname || '.' || c.relname || '.' || att.attname as name
      from pg_attribute att
      join pg_class c on c.oid = att.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(att.attacl) a
      where n.nspname in ${SCHEMAS} and att.attacl is not null
        and (a.grantee = 0 or a.grantee = 'anon'::regrole)
      order by 1`);
    expect(rows.map((r) => r.name)).toEqual([]);
  });

  it('anon and PUBLIC cannot execute any function', async () => {
    const rows = await t.admin<{ sig: string }>(`
      select p.oid::regprocedure::text as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ${SCHEMAS}
        and (has_function_privilege('anon', p.oid, 'EXECUTE')
          or exists (
            select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
            where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
      order by 1`);
    expect(rows.map((r) => r.sig)).toEqual([]);
  });

  it('every function has a fixed search_path', async () => {
    const rows = await t.admin<{ sig: string }>(`
      select p.oid::regprocedure::text as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ${SCHEMAS} and p.prokind = 'f'
        and not exists (
          select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')
      order by 1`);
    expect(rows.map((r) => r.sig)).toEqual([]);
  });

  it('only the functions in allowed-functions.json are executable by authenticated', async () => {
    const rows = await t.admin<{ sig: string }>(`
      select p.oid::regprocedure::text as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ${SCHEMAS} and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      order by 1`);
    const granted = rows.map((r) => r.sig).sort();
    expect(
      granted.filter((sig) => !ALLOWED.includes(sig)),
      'granted but not listed',
    ).toEqual([]);
    expect(
      ALLOWED.filter((sig) => !granted.includes(sig)),
      'listed but not granted',
    ).toEqual([]);
  });

  it('security definer functions are not executable by anon or PUBLIC', async () => {
    const rows = await t.admin<{ sig: string }>(`
      select p.oid::regprocedure::text as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef and n.nspname in ${SCHEMAS}
        and (has_function_privilege('anon', p.oid, 'EXECUTE')
          or exists (
            select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
            where a.grantee = 0))
      order by 1`);
    expect(rows.map((r) => r.sig)).toEqual([]);
  });

  it('append-only tables: no role may update, delete or truncate, and no policy allows it', async () => {
    for (const table of APPEND_ONLY_TABLES) {
      const exists = await t.admin<{ ok: boolean }>(
        `select to_regclass('public.' || $1) is not null as ok`,
        [table],
      );
      if (!exists[0]?.ok) continue;
      const grants = await t.admin<{ grantee: string; privilege: string }>(
        `select case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as grantee,
                a.privilege_type as privilege
         from pg_class c cross join lateral aclexplode(c.relacl) a
         where c.oid = ('public.' || $1)::regclass
           and a.privilege_type in ('UPDATE', 'DELETE', 'TRUNCATE')
           and a.grantee <> c.relowner`,
        [table],
      );
      expect(grants, table).toEqual([]);
      const policies = await t.admin<{ policyname: string }>(
        `select policyname from pg_policies
         where schemaname = 'public' and tablename = $1 and cmd in ('UPDATE', 'DELETE', 'ALL')`,
        [table],
      );
      expect(policies, table).toEqual([]);
    }
  });

  it('every column that points to a stored file is covered by private.is_file_referenced', async () => {
    // The queue lists objects to delete: it is not a reference.
    const columns = await t.admin<{ tbl: string; col: string }>(`
      select c.table_name as tbl, c.column_name as col
      from information_schema.columns c
      join information_schema.tables tb
        on tb.table_schema = c.table_schema and tb.table_name = c.table_name
      where c.table_schema = 'public' and tb.table_type = 'BASE TABLE'
        and right(c.column_name, 5) = '_path'
        and c.table_name <> 'storage_deletions'
      order by 1, 2`);
    expect(columns.length).toBeGreaterThan(0);
    const rows = await t.admin<{ def: string }>(
      `select pg_get_functiondef('private.is_file_referenced(text)'::regprocedure) as def`,
    );
    const body = (rows[0]?.def ?? '').replace(/\s+/g, ' ');
    // Each table appears as "public.<table> <alias>" and the column as "<alias>.<column>".
    const missing = columns.filter(({ tbl, col }) => {
      const alias = new RegExp(`public\\.${tbl} (\\w+)`).exec(body)?.[1];
      return !alias || !body.includes(`${alias}.${col}`);
    });
    expect(missing).toEqual([]);
  });
});
