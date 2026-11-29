import { createClient } from '@supabase/supabase-js';
import { inject } from 'vitest';
import type { Database } from '@/types/database';
import { createSupabaseServices } from '../supabase';
import { loose, type DataClient, type SupabaseLike } from '../supabase/client';
import { SupabaseAuthService } from '../supabase/supabase-auth-service';
import type { DataServices, SignInInput } from '../types';
import type { Actor, ContractEnv, LedgerTable, Phase } from './harness';

/** What supabase/tests/contract-runner.mjs passes to the run (vitest.supabase.config.ts). */
export interface ContractConfig {
  url: string;
  anonKey: string;
  run: string;
  accounts: Record<Actor | 'driver' | 'inactive', SignInInput>;
}

declare module 'vitest' {
  export interface ProvidedContext {
    contract: ContractConfig;
  }
}

/** Every temporary object goes to stdout at once, so an interrupted run can still be cleaned. */
export const LEDGER_PREFIX = 'CONTRACT_LEDGER ';

function newClient(config: ContractConfig): DataClient {
  return createClient<Database>(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * TSGDEV for the contract (pnpm test:supabase only, never in the CI): one client and session per
 * role, the same Supabase adapters as the web app, and the ledger printed for the runner.
 */
export async function createSupabaseContractEnv(): Promise<ContractEnv> {
  const config = inject('contract');
  const services = {} as Record<Actor, DataServices>;
  for (const actor of ['admin', 'manager', 'operator'] as const) {
    const client = newClient(config);
    const actorServices = createSupabaseServices(async () => client);
    await actorServices.auth.signIn(config.accounts[actor]);
    services[actor] = actorServices;
  }
  const log = (op: 'create' | 'delete', table: LedgerTable, id: string, label = '') => {
    console.log(`${LEDGER_PREFIX}${JSON.stringify({ op, table, id, label })}`);
  };
  // A phase is present when its first table answers (not "relation does not exist").
  const PHASE_TABLE: Record<Phase, string> = {
    B: 'suppliers',
    C: 'purchase_orders',
    D: 'work_orders',
    E: 'audit_log',
  };
  const probe = newClient(config);
  const phases = new Map<Phase, Promise<boolean>>();
  const hasPhase = (phase: Phase) => {
    if (!phases.has(phase)) {
      phases.set(
        phase,
        // A GET, never HEAD: a HEAD request on a missing table returns no error (empty 404).
        Promise.resolve(loose(probe).from(PHASE_TABLE[phase]).select('*').limit(1)).then(
          ({ error, status }) =>
            !error ||
            (status !== 404 &&
              !/42P01|PGRST205|does not exist|schema cache/.test(`${error.code} ${error.message}`)),
        ),
      );
    }
    return phases.get(phase) as Promise<boolean>;
  };
  return {
    name: 'supabase',
    run: config.run,
    services,
    deniedAccounts: { driver: config.accounts.driver, inactive: config.accounts.inactive },
    newAuth() {
      const client = newClient(config);
      return new SupabaseAuthService(async () => client as unknown as SupabaseLike);
    },
    track: (table, id, label) => log('create', table, id, label),
    deleted: (table, id) => log('delete', table, id),
    permanentRowsAllowed: false,
    hasPhase,
  };
}
