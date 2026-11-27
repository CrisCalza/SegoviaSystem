import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * pnpm test:supabase only (supabase/tests/contract-runner.mjs starts it after its pre-check):
 * the repository contract against TSGDEV, in Node, one file, one test at a time. The runner
 * passes the run configuration as CONTRACT_CONFIG (JSON); never used by pnpm test or the CI.
 */
const raw = process.env.CONTRACT_CONFIG;
if (!raw) throw new Error('Run it with pnpm test:supabase (CONTRACT_CONFIG missing).');

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/data/contract/run-supabase.contract.ts'],
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 60_000,
    hookTimeout: 120_000,
    bail: 0,
    provide: { contract: JSON.parse(raw) },
  },
});
