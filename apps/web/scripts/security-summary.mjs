// Security summary of the migrations: pnpm security:summary
//
// Applies supabase/migrations/*.sql one by one in PGlite (in process, no Docker, no network),
// with the Supabase stubs and Supabase's default privileges, and after each migration compares
// the catalog with the previous state: grants to authenticated, functions (security definer and
// who may execute them), RLS policies with the capabilities they check, and role_capabilities.
// Writes docs/security-review.md.
//
//   pnpm security:summary            regenerate docs/security-review.md
//   pnpm security:summary --check    exit 1 if docs/security-review.md is not up to date (Vitest)
//
// Never connects to a real database.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MIGRATIONS_DIR = resolve(ROOT, 'supabase/migrations');
const OUTPUT = resolve(ROOT, 'docs/security-review.md');
const CHECK = process.argv.includes('--check');

const read = (path) => readFileSync(resolve(ROOT, path), 'utf8');

const SCHEMAS = `('public', 'private', 'storage')`;

async function snapshot(db) {
  const q = async (sql) => (await db.query(sql)).rows;
  const grants = await q(`
    select n.nspname || '.' || c.relname as name,
           string_agg(distinct a.privilege_type, ', ' order by a.privilege_type) as privileges
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(c.relacl) a
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm', 'S')
      and a.grantee = 'authenticated'::regrole
    group by 1`);
  const columnGrants = await q(`
    select n.nspname || '.' || c.relname || '.' || att.attname as name,
           string_agg(distinct a.privilege_type, ', ' order by a.privilege_type) as privileges
    from pg_attribute att
    join pg_class c on c.oid = att.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(att.attacl) a
    where n.nspname in ('public', 'private') and att.attacl is not null
      and a.grantee = 'authenticated'::regrole
    group by 1`);
  const functions = await q(`
    select case when n.nspname = 'public' then '' else n.nspname || '.' end
             || p.oid::regprocedure::text as name,
           p.prosecdef as definer,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as callable,
           md5(pg_get_functiondef(p.oid)) as hash
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prokind = 'f'`);
  const policies = await q(`
    select schemaname || '.' || tablename || ' / ' || policyname as name,
           cmd, array_to_string(roles, ', ') as roles,
           coalesce(qual, '') || ' ' || coalesce(with_check, '') as expr
    from pg_policies where schemaname in ${SCHEMAS}`);
  const caps = (await db.query(`select to_regclass('public.role_capabilities') is not null as ok`))
    .rows[0].ok
    ? await q(`select role || ': ' || capability as name from public.role_capabilities`)
    : [];
  const rls = await q(`
    select n.nspname || '.' || c.relname as name from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and c.relrowsecurity`);

  const byName = (rows, value) => new Map(rows.map((r) => [r.name, value(r)]));
  return {
    grants: byName(grants, (r) => r.privileges),
    columnGrants: byName(columnGrants, (r) => r.privileges),
    functions: byName(functions, (r) => ({
      definer: r.definer,
      callable: r.callable,
      hash: r.hash,
    })),
    policies: byName(policies, (r) => ({
      cmd: r.cmd,
      roles: r.roles,
      caps: [...new Set([...r.expr.matchAll(/has_capability\('([^']+)'/g)].map((m) => m[1]))]
        .sort()
        .join(', '),
    })),
    caps: new Set(caps.map((r) => r.name)),
    rls: new Set(rls.map((r) => r.name)),
  };
}

const sorted = (iterable) => [...iterable].sort((a, b) => a.localeCompare(b));

function diffMap(before, after, same = (a, b) => JSON.stringify(a) === JSON.stringify(b)) {
  const added = [];
  const changed = [];
  const removed = [];
  for (const key of sorted(after.keys())) {
    if (!before.has(key)) added.push(key);
    else if (!same(before.get(key), after.get(key))) changed.push(key);
  }
  for (const key of sorted(before.keys())) if (!after.has(key)) removed.push(key);
  return { added, changed, removed };
}

const fnLabel = (f) =>
  `${f.definer ? 'security definer' : 'security invoker'}, ${f.callable ? 'authenticated la ejecuta' : 'sin EXECUTE para authenticated'}`;

function section(name, before, after) {
  const lines = [`## ${name}`, ''];
  const push = (title, rows) => {
    if (rows.length === 0) return;
    lines.push(`**${title}**`, '', ...rows, '');
  };

  const rlsNew = sorted([...after.rls].filter((x) => !before.rls.has(x)));
  push(
    'RLS activado',
    rlsNew.map((x) => `- \`${x}\``),
  );

  const g = diffMap(before.grants, after.grants);
  push('Permisos de tabla para authenticated', [
    ...g.added.map((k) => `- \`${k}\`: ${after.grants.get(k)}`),
    ...g.changed.map((k) => `- \`${k}\`: ${before.grants.get(k)} → ${after.grants.get(k)}`),
    ...g.removed.map((k) => `- \`${k}\`: quitado (${before.grants.get(k)})`),
  ]);

  const cg = diffMap(before.columnGrants, after.columnGrants);
  push('Permisos de columna para authenticated', [
    ...cg.added.map((k) => `- \`${k}\`: ${after.columnGrants.get(k)}`),
    ...cg.changed.map(
      (k) => `- \`${k}\`: ${before.columnGrants.get(k)} → ${after.columnGrants.get(k)}`,
    ),
    ...cg.removed.map((k) => `- \`${k}\`: quitado`),
  ]);

  const f = diffMap(before.functions, after.functions);
  push('Funciones', [
    ...f.added.map((k) => `- nueva \`${k}\`: ${fnLabel(after.functions.get(k))}`),
    ...f.changed.map((k) => {
      const a = before.functions.get(k);
      const b = after.functions.get(k);
      const what =
        a.definer !== b.definer || a.callable !== b.callable ? fnLabel(b) : 'cuerpo nuevo';
      return `- cambia \`${k}\`: ${what}`;
    }),
    ...f.removed.map((k) => `- borrada \`${k}\``),
  ]);

  const p = diffMap(before.policies, after.policies);
  const pol = (k) => {
    const v = after.policies.get(k);
    return `- \`${k}\` (${v.cmd}, ${v.roles}): ${v.caps || 'sin has_capability'}`;
  };
  push('Políticas', [
    ...p.added.map((k) => pol(k).replace('- ', '- nueva ')),
    ...p.changed.map((k) => pol(k).replace('- ', '- cambia ')),
    ...p.removed.map((k) => `- borrada \`${k}\``),
  ]);

  const capsAdded = sorted([...after.caps].filter((x) => !before.caps.has(x)));
  const capsRemoved = sorted([...before.caps].filter((x) => !after.caps.has(x)));
  push('Capacidades por rol', [
    ...capsAdded.map((x) => `- agrega ${x}`),
    ...capsRemoved.map((x) => `- quita ${x}`),
  ]);

  if (lines.length === 2) lines.push('Sin cambios de seguridad.', '');
  return lines.join('\n');
}

function finalState(state) {
  const lines = ['## Estado final', ''];
  lines.push('**Funciones que authenticated puede ejecutar**', '');
  for (const [name, f] of [...state.functions].sort(([a], [b]) => a.localeCompare(b))) {
    if (f.callable) lines.push(`- \`${name}\`${f.definer ? ' (security definer)' : ''}`);
  }
  lines.push(
    '',
    '**Políticas por tabla**',
    '',
    '| Tabla | Operación | Capacidades |',
    '| --- | --- | --- |',
  );
  for (const [name, p] of [...state.policies].sort(([a], [b]) => a.localeCompare(b))) {
    const [table] = name.split(' / ');
    lines.push(`| \`${table}\` | ${p.cmd} | ${p.caps || '—'} |`);
  }
  lines.push('', '**Capacidades por rol**', '');
  const byRole = new Map();
  for (const entry of state.caps) {
    const [role, cap] = entry.split(': ');
    byRole.set(role, [...(byRole.get(role) ?? []), cap]);
  }
  for (const role of sorted(byRole.keys())) {
    lines.push(
      `- **${role}** (${byRole.get(role).length}): ${sorted(byRole.get(role)).join(', ')}`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(read('supabase/tests/supabase-stubs.sql'));
  await db.exec(read('supabase/tests/supabase-default-privileges.sql'));
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  let state = await snapshot(db);
  const sections = [];
  for (const file of files) {
    await db.exec(readFileSync(resolve(MIGRATIONS_DIR, file), 'utf8'));
    const next = await snapshot(db);
    sections.push(section(file, state, next));
    state = next;
  }
  await db.close();

  const output = [
    '# Revisión de seguridad de las migraciones',
    '',
    'Generado con `pnpm security:summary` (PGlite, sin red). No se edita a mano: se regenera con cada migración, y una prueba de Vitest falla si quedó desactualizado.',
    '',
    'Por migración: tablas con RLS, permisos para `authenticated`, funciones (security definer y quién las ejecuta), políticas con las capacidades que validan y capacidades por rol. `anon` y `PUBLIC` no reciben nada: lo exige `src/data/supabase/invariants.test.ts`.',
    '',
    ...sections,
    finalState(state),
  ].join('\n');

  if (CHECK) {
    let current = '';
    try {
      current = readFileSync(OUTPUT, 'utf8');
    } catch {
      // Missing file: not up to date.
    }
    if (current.replace(/\r\n/g, '\n') !== output) {
      console.error('docs/security-review.md no está al día. Corre pnpm security:summary.');
      process.exit(1);
    }
    console.log('docs/security-review.md está al día.');
    return;
  }
  writeFileSync(OUTPUT, output);
  console.log(`Escrito docs/security-review.md (${files.length} migraciones).`);
}

await main();
