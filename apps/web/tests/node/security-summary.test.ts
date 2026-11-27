import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * docs/security-review.md is generated from the migrations by pnpm security:summary (PGlite, no
 * network). A migration added without regenerating it fails here.
 */
const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('pnpm security:summary', () => {
  it('docs/security-review.md matches the migrations', () => {
    const result = spawnSync(process.execPath, ['scripts/security-summary.mjs', '--check'], {
      cwd: WEB,
      encoding: 'utf8',
      timeout: 60_000,
    });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  }, 60_000);
});
