import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

/**
 * Supabase client for the browser, created on first use (the library loads as its own chunk,
 * so demo mode never downloads it). Only the anon key: the service role key must never reach
 * the frontend. The session is kept in localStorage and its token refreshes by itself.
 *
 * The rest of the app talks to it through the small interface below, so tests can pass a fake
 * and the untyped parts (RPCs added after the last `pnpm db:types`) are validated with zod.
 */

export interface SupabaseAuthError {
  message: string;
  status?: number;
  code?: string;
  name?: string;
}

export interface SupabaseSession {
  user: { id: string; email?: string | null };
}

export interface SupabaseResult<T = unknown> {
  data: T;
  error: { message: string; code?: string; details?: string | null } | null;
}

export interface SupabaseLike {
  auth: {
    getSession(): Promise<{
      data: { session: SupabaseSession | null };
      error: SupabaseAuthError | null;
    }>;
    signInWithPassword(credentials: { email: string; password: string }): Promise<{
      data: { session: SupabaseSession | null };
      error: SupabaseAuthError | null;
    }>;
    signOut(): Promise<{ error: SupabaseAuthError | null }>;
    onAuthStateChange(callback: (event: string, session: SupabaseSession | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
  };
  from(table: 'profiles'): {
    select(columns: string): {
      eq(column: string, value: string): { maybeSingle(): PromiseLike<SupabaseResult> };
    };
  };
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<SupabaseResult>;
}

/** The typed client the data adapters use (same instance as the login). */
export type DataClient = SupabaseClient<Database>;

let client: Promise<DataClient> | null = null;

/** The one Supabase client of the app, created on first use. */
export function getDataClient(): Promise<DataClient> {
  client ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en apps/web/.env.local');
    }
    return createClient<Database>(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  });
  return client;
}

/** The same client seen through the small interface of the login (tests pass a fake). */
export function getSupabaseClient(): Promise<SupabaseLike> {
  return getDataClient() as unknown as Promise<SupabaseLike>;
}

interface LooseTable {
  Row: Record<string, unknown>;
  Insert: Record<string, unknown>;
  Update: Record<string, unknown>;
  Relationships: [];
}

/**
 * The same client with tables, views and functions typed loosely: for objects added by
 * migrations newer than the last `pnpm db:types`. Every row is still validated with zod
 * (mappers), so a wrong column fails loudly at run time.
 */
export interface LooseDatabase {
  public: {
    Tables: Record<string, LooseTable>;
    Views: Record<string, { Row: Record<string, unknown>; Relationships: [] }>;
    Functions: Record<string, { Args: Record<string, unknown>; Returns: unknown }>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
export type LooseClient = SupabaseClient<LooseDatabase>;

export function loose(client: DataClient): LooseClient {
  return client as unknown as LooseClient;
}
