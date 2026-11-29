import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * supabase/tests/security-check.mjs only runs by hand against TSGDEV, so a load error (like the
 * `URL` constant that shadowed the global class) used to show up only there. Here the script runs
 * in its offline mode (--self-check) with dummy credentials: it must load, validate its
 * configuration and expected-capabilities.json and exit 0. Network calls are blocked by a preload
 * and file writes by Node's permission model, so a call that slipped in would fail the test.
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const SCRIPT = resolve(ROOT, 'supabase/tests/security-check.mjs');
const EXPECTED = JSON.parse(
  readFileSync(resolve(ROOT, 'supabase/tests/expected-capabilities.json'), 'utf8'),
) as Record<string, string[]>;

const BLOCK_NETWORK = [
  "import net from 'node:net';",
  "const blocked = () => { throw new Error('self-check: llamada de red bloqueada'); };",
  'globalThis.fetch = blocked;',
  'net.Socket.prototype.connect = blocked;',
].join('\n');

const DUMMY_ENV: Record<string, string> = {
  SUPABASE_URL: 'https://self-check.invalid',
  SUPABASE_ANON_KEY: 'not-a-key',
  TEST_ADMIN_EMAIL: 'admin@self-check.invalid',
  TEST_ADMIN_PASSWORD: 'x',
  TEST_MANAGER_EMAIL: 'manager@self-check.invalid',
  TEST_MANAGER_PASSWORD: 'x',
  TEST_OPERATOR_EMAIL: 'operator@self-check.invalid',
  TEST_OPERATOR_PASSWORD: 'x',
  TEST_DRIVER_EMAIL: 'driver@self-check.invalid',
  TEST_DRIVER_PASSWORD: 'x',
  TEST_INACTIVE_EMAIL: 'inactive@self-check.invalid',
  TEST_INACTIVE_PASSWORD: 'x',
};

function selfCheck(env: Record<string, string | undefined>) {
  // Only PATH and SYSTEMROOT from the real environment: never the developer's credentials.
  const base = { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT };
  return spawnSync(
    process.execPath,
    [
      '--permission',
      '--allow-fs-read=*',
      '--import',
      `data:text/javascript,${encodeURIComponent(BLOCK_NETWORK)}`,
      SCRIPT,
      '--self-check',
    ],
    { cwd: ROOT, env: { ...base, ...env }, encoding: 'utf8', timeout: 20_000 },
  );
}

describe('security-check.mjs --self-check', () => {
  it('loads the configuration and the expected capabilities, then exits 0 offline', () => {
    const run = selfCheck(DUMMY_ENV);
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('Autocomprobación correcta');
    // The same banner as a real run: the project URL, never the source of the URL class.
    expect(run.stdout).toContain('Proyecto: https://self-check.invalid');
    expect(run.stdout).not.toContain('class URL');
    for (const [role, list] of Object.entries(EXPECTED)) {
      expect(run.stdout).toContain(`${role} ${list.length}`);
    }
  });

  it('stops with exit 2 when a variable is missing', () => {
    const run = selfCheck({ ...DUMMY_ENV, SUPABASE_ANON_KEY: undefined });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('Falta la variable SUPABASE_ANON_KEY');
  });

  it('stops with exit 2 when two test accounts share an email', () => {
    const run = selfCheck({ ...DUMMY_ENV, TEST_MANAGER_EMAIL: DUMMY_ENV.TEST_ADMIN_EMAIL });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('son el mismo correo');
  });

  it('stops with exit 2 when SUPABASE_URL is not an https URL', () => {
    const run = selfCheck({ ...DUMMY_ENV, SUPABASE_URL: 'not-a-url' });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('SUPABASE_URL no es una URL válida');
  });
});

describe('security-check.mjs source', () => {
  const source = readFileSync(SCRIPT, 'utf8');

  it('probes tables with GET, never HEAD (a HEAD on a missing table returns no error)', () => {
    const detect = source.slice(
      source.indexOf('async function tableExists'),
      source.indexOf('const ZERO_UUID'),
    );
    expect(detect).toContain('select(columns).limit(1)');
    expect(detect).toContain('missingTable(res.error)');
    expect(detect).not.toContain('head: true');
    const phases = readFileSync(resolve(ROOT, 'supabase/tests/security-check-phases.mjs'), 'utf8');
    expect(phases).not.toMatch(/export async function checkPhases/);
    expect(phases).toContain('export function phaseSections');
  });

  it('runs every section isolated and always cleans up (section-runner.mjs)', () => {
    expect(source).toContain('await runSections(');
    expect(source).toContain('isFatal: (error) => error instanceof Abort');
    expect(source).toMatch(/sección\(es\) no se completaron/);
  });

  it('does not declare, print or pass a value named URL (the global class)', () => {
    expect(source).not.toMatch(/\b(?:const|let|var|function|class)\s+URL\b/);
    expect(source).not.toMatch(/\$\{\s*URL\s*\}/);
    expect(source).not.toMatch(/[(,]\s*URL\s*[,)]/);
    expect(source).toMatch(/new URL\(/);
  });

  it('never takes a calendar date from UTC (toISOString) outside sv-date.mjs', () => {
    expect(source).not.toMatch(/toISOString\(\)\.slice\(0, 10\)/);
    // The old UTC helper; sv_today() in comments and svToday() are fine.
    expect(source).not.toMatch(/(?<!\w)today\(\)/);
    expect(source).toContain("from './sv-date.mjs'");
  });
});
