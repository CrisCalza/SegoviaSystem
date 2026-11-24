import { PGlite } from '@electric-sql/pglite';

/**
 * In-process PostgreSQL (PGlite, WebAssembly: no Docker, no network) to check the
 * migrations, the seed and the RLS rules in Vitest. It stubs only what Supabase
 * provides and the migrations use: the anon / authenticated roles, auth.users,
 * auth.uid() and storage.buckets / storage.objects.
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
  /** Runs SQL as the database owner (like a migration or the dashboard). */
  admin<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Creates an auth user (the trigger creates an inactive observer profile) and sets its profile. */
  createUser(role: string, isActive: boolean): Promise<string>;
}

export interface TestDbOptions {
  /** Load supabase/seed.sql after the migrations. */
  seed?: boolean;
  /** SQL run before the migrations, to mimic objects Supabase creates in a new project. */
  beforeMigrations?: string;
}

export async function createTestDb({
  seed = false,
  beforeMigrations,
}: TestDbOptions = {}): Promise<TestDb> {
  const db = await PGlite.create();
  await db.exec(SUPABASE_STUBS);
  if (beforeMigrations) await db.exec(beforeMigrations);
  for (const path of Object.keys(MIGRATIONS).sort()) {
    await db.exec(MIGRATIONS[path] ?? '');
  }
  if (seed) await db.exec(seedSql());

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

  return { db, as, admin, createUser };
}
