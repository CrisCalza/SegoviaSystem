import type { AuthService, DataServices, SignInInput, UploadFile } from '../types';

/**
 * Repository contract: the same cases run against the demo layer (Vitest, in the CI) and against
 * TSGDEV (pnpm test:supabase, by hand). Each environment provides signed-in services for the
 * three roles, the two accounts that may not use the web app, and a ledger of every temporary
 * object a case creates, so the TSGDEV runner can delete exactly those afterwards.
 */
export type Actor = 'admin' | 'manager' | 'operator';

export type LedgerTable =
  | 'fleets'
  | 'vehicles'
  | 'vehicle_models'
  | 'part_categories'
  | 'units_of_measure'
  | 'maintenance_types'
  | 'employees'
  | 'maintenances'
  | 'parts'
  | 'suppliers'
  | 'salespeople'
  | 'purchase_orders'
  | 'diagnoses'
  | 'work_orders';

/** Phases whose tables may be missing in TSGDEV while their migrations are not applied yet. */
export type Phase = 'B' | 'C' | 'D' | 'E';

export interface ContractEnv {
  name: 'mock' | 'supabase';
  /** Suffix of this run: every temporary object carries it in its name. */
  run: string;
  services: Record<Actor, DataServices>;
  /** Driver and inactive accounts: signing in must be refused. */
  deniedAccounts: Record<'driver' | 'inactive', SignInInput>;
  /** A fresh, signed-out auth service to try those accounts. */
  newAuth(): AuthService;
  /** Records a temporary object (the TSGDEV runner deletes it in its cleanup). */
  track(table: LedgerTable, id: string, label: string): void;
  /** Records that a case deleted it on purpose (the cleanup must not find it). */
  deleted(table: LedgerTable, id: string): void;
  /**
   * Whether cases may create rows nobody can delete afterwards (the append-only inventory
   * ledger: receiving a purchase, adjusting). True in the demo layer; false in TSGDEV, so a run
   * never leaves permanent rows there (decisions.md).
   */
  permanentRowsAllowed: boolean;
  /** Whether the phase's migrations are in the database (always true in the demo layer). */
  hasPhase(phase: Phase): Promise<boolean>;
}

/** 1 × 1 transparent PNG: the bucket accepts image/png. */
const PNG_1X1 = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  ),
  (c) => c.charCodeAt(0),
);

export function pngFile(name: string): UploadFile {
  const blob = new Blob([PNG_1X1], { type: 'image/png' });
  return Object.assign(blob, { name });
}
