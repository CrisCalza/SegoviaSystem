import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

/**
 * In-process PostgreSQL (PGlite, WebAssembly: no Docker, no network) to check the
 * migrations, the seed and the RLS rules in Vitest. It stubs only what Supabase
 * provides and the migrations use: the anon / authenticated roles, auth.users,
 * auth.uid(), storage.buckets / storage.objects and the extensions schema (btree_gist).
 *
 * This is a fast safety net, not a replacement for the security check against the
 * real development project (supabase/tests/security-check.mjs).
 */

/** Migration files (sorted by their timestamped names) and the seed, read at build time by Vite. */
const MIGRATIONS = import.meta.glob<string>('../../../../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const SEED = import.meta.glob<string>('../../../../../supabase/seed.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const SUPABASE_STUBS = `
-- Supabase installs extensions in their own schema.
create schema extensions;

create role anon nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'
);
-- Same contract as Supabase: the signed-in user's id from the request JWT.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid default auth.uid()
);
alter table storage.objects enable row level security;

grant usage on schema public, auth, storage to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
`;

export function migrationNames(): string[] {
  return Object.keys(MIGRATIONS)
    .sort()
    .map((path) => path.split('/').pop() ?? path);
}

export function seedSql(): string {
  const sql = Object.values(SEED)[0];
  if (sql === undefined) throw new Error('supabase/seed.sql not found');
  return sql;
}

export interface TestDb {
  db: PGlite;
  /** Runs SQL as a role: anon, or authenticated with the given user id (null = no user). */
  as<T>(
    role: 'anon' | 'authenticated',
    userId: string | null,
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  /**
   * Runs SQL as a role and ALWAYS rolls back, so a matrix of attempts can reuse the same
   * fixtures. Returns the rows (and how many were affected) or the error message.
   */
  attempt<T>(
    role: 'anon' | 'authenticated',
    userId: string | null,
    sql: string,
    params?: unknown[],
  ): Promise<AttemptResult<T>>;
  /** Runs SQL as the database owner (like a migration or the dashboard). */
  admin<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Creates an auth user (the trigger creates an inactive observer profile) and sets its profile. */
  createUser(role: string, isActive: boolean): Promise<string>;
  /** Runs the migrations skipped by stopBefore. */
  runRemainingMigrations(): Promise<void>;
  /** Runs these migration files (by name prefix) again, to check they are safe to repeat. */
  rerunMigrations(prefixes: string[]): Promise<void>;
}

export type AttemptResult<T> =
  { ok: true; rows: T[]; affected: number } | { ok: false; error: string };

class Rollback extends Error {}

export interface TestDbOptions {
  /** Load supabase/seed.sql after the migrations. */
  seed?: boolean;
  /** SQL run before the migrations, to mimic objects Supabase creates in a new project. */
  beforeMigrations?: string;
  /**
   * Stop before the first migration whose file name starts with this prefix (e.g. a
   * timestamp), to put data in the old schema; then call runRemainingMigrations().
   */
  stopBefore?: string;
}

export async function createTestDb({
  seed = false,
  beforeMigrations,
  stopBefore,
}: TestDbOptions = {}): Promise<TestDb> {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(SUPABASE_STUBS);
  if (beforeMigrations) await db.exec(beforeMigrations);
  const paths = Object.keys(MIGRATIONS).sort();
  const fileName = (path: string) => path.split('/').pop() ?? path;
  const stopAt =
    stopBefore === undefined
      ? paths.length
      : paths.findIndex((path) => fileName(path).startsWith(stopBefore));
  if (stopAt < 0) throw new Error(`No migration starts with ${stopBefore}`);
  for (const path of paths.slice(0, stopAt)) {
    await db.exec(MIGRATIONS[path] ?? '');
  }
  let pending = paths.slice(stopAt);
  if (seed && pending.length > 0) throw new Error('seed needs every migration');
  if (seed) await db.exec(seedSql());

  const runRemainingMigrations = async () => {
    for (const path of pending) await db.exec(MIGRATIONS[path] ?? '');
    pending = [];
  };
  const rerunMigrations = async (prefixes: string[]) => {
    for (const prefix of prefixes) {
      const path = paths.find((p) => fileName(p).startsWith(prefix));
      if (!path) throw new Error(`No migration starts with ${prefix}`);
      await db.exec(MIGRATIONS[path] ?? '');
    }
  };

  const admin = async <T>(sql: string, params: unknown[] = []) =>
    (await db.query<T>(sql, params)).rows;

  const as = async <T>(
    role: 'anon' | 'authenticated',
    userId: string | null,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> => {
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  };

  const attempt = async <T>(
    role: 'anon' | 'authenticated',
    userId: string | null,
    sql: string,
    params: unknown[] = [],
  ): Promise<AttemptResult<T>> => {
    let result: AttemptResult<T> = { ok: false, error: 'not run' };
    try {
      await db.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
        await tx.exec(`set local role ${role}`);
        try {
          const res = await tx.query<T>(sql, params);
          // SELECT reports 0 affected rows; count what it returned instead.
          result = {
            ok: true,
            rows: res.rows,
            affected: Math.max(res.affectedRows ?? 0, res.rows.length),
          };
        } catch (error) {
          result = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }
        throw new Rollback();
      });
    } catch (error) {
      if (!(error instanceof Rollback)) throw error;
    }
    return result;
  };

  const createUser = async (role: string, isActive: boolean) => {
    const id = crypto.randomUUID();
    await admin(`insert into auth.users (id, email) values ($1, $2)`, [
      id,
      `${role}-${id}@test.local`,
    ]);
    await admin(`update public.profiles set role = $2, is_active = $3 where id = $1`, [
      id,
      role,
      isActive,
    ]);
    return id;
  };

  return { db, as, attempt, admin, createUser, runRemainingMigrations, rerunMigrations };
}
