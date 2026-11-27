import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * pnpm test:supabase (supabase/tests/contract-runner.mjs) only runs by hand against TSGDEV. Here
 * its offline mode runs with dummy credentials, network calls blocked and file writes forbidden
 * by Node's permission model: it must load, validate and exit 0 without touching anything.
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const SCRIPT = resolve(ROOT, 'supabase/tests/contract-runner.mjs');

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

describe('contract-runner.mjs --self-check', () => {
  it('validates the configuration offline and exits 0', () => {
    const run = selfCheck(DUMMY_ENV);
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('Autocomprobación correcta');
    expect(run.stdout).toContain('Proyecto: https://self-check.invalid');
  });

  it('stops with exit 2 when a variable is missing', () => {
    const run = selfCheck({ ...DUMMY_ENV, TEST_OPERATOR_PASSWORD: undefined });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('Falta la variable TEST_OPERATOR_PASSWORD');
  });

  it('stops with exit 2 when two accounts are the same', () => {
    const run = selfCheck({ ...DUMMY_ENV, TEST_DRIVER_EMAIL: DUMMY_ENV.TEST_ADMIN_EMAIL });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('deben ser distintas');
  });
});

describe('contract-runner.mjs source', () => {
  const source = readFileSync(SCRIPT, 'utf8');

  it('cleans only ledger ids whose name carries the run suffix', () => {
    expect(source).toContain('.includes(ledger.run)');
    expect(source).toMatch(/\.in\('id', deletable\)/);
  });

  it('never runs in the CI: pnpm test does not include the Supabase contract file', () => {
    const viteConfig = readFileSync(resolve(ROOT, 'apps/web/vite.config.ts'), 'utf8');
    expect(viteConfig).not.toContain('run-supabase.contract');
    const workflows = readFileSync(resolve(ROOT, '.github/workflows/ci.yml'), 'utf8');
    expect(workflows).not.toContain('test:supabase');
  });
});
