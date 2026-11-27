import { createMockServices } from './mock';
import { withPermissions } from './permissions-guard';
import { createSupabaseServices } from './supabase';
import { getSupabaseClient } from './supabase/client';
import { SupabaseAuthService } from './supabase/supabase-auth-service';
import { SupabaseUserRepository } from './supabase/supabase-user-repository';
import type { DataServices } from './types';

export type DataMode = 'mock' | 'supabase';
export type AuthMode = 'mock' | 'supabase';

export function resolveDataMode(raw: string | undefined): DataMode {
  return raw === 'supabase' ? 'supabase' : 'mock';
}

export function resolveAuthMode(raw: string | undefined): AuthMode {
  return raw === 'supabase' ? 'supabase' : 'mock';
}

/** The variables the app reads (Vite inlines them at build time). */
export interface AppEnv {
  VITE_DATA_MODE?: string;
  VITE_AUTH_MODE?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

/**
 * What is wrong with the configuration, one Spanish line per problem naming the variable, or an
 * empty list. Supabase data needs the real login (VITE_AUTH_MODE=supabase) and both Supabase
 * variables; the real login alone needs the two Supabase variables.
 */
export function configProblems(env: AppEnv): string[] {
  const problems: string[] = [];
  const dataMode = resolveDataMode(env.VITE_DATA_MODE);
  const authMode = resolveAuthMode(env.VITE_AUTH_MODE);
  for (const [name, value] of [
    ['VITE_DATA_MODE', env.VITE_DATA_MODE],
    ['VITE_AUTH_MODE', env.VITE_AUTH_MODE],
  ] as const) {
    if (value !== undefined && value !== '' && value !== 'mock' && value !== 'supabase') {
      problems.push(`${name} debe ser "mock" o "supabase" (ahora: "${value}").`);
    }
  }
  if (dataMode === 'supabase' && authMode !== 'supabase') {
    problems.push('VITE_AUTH_MODE debe ser "supabase" cuando VITE_DATA_MODE es "supabase".');
  }
  if (dataMode === 'supabase' || authMode === 'supabase') {
    if (!env.VITE_SUPABASE_URL?.trim()) problems.push('Falta la variable VITE_SUPABASE_URL.');
    else if (!/^https:\/\//.test(env.VITE_SUPABASE_URL.trim())) {
      problems.push('VITE_SUPABASE_URL debe empezar con https://.');
    }
    if (!env.VITE_SUPABASE_ANON_KEY?.trim()) {
      problems.push('Falta la variable VITE_SUPABASE_ANON_KEY.');
    }
  }
  return problems;
}

/**
 * Picks the implementation from VITE_DATA_MODE (default: mock) and VITE_AUTH_MODE (default:
 * mock). With demo data, the login can still be real Supabase Auth: then the session, the
 * capabilities and the Usuarios screen come from Supabase, and the demo data applies the
 * signed-in user's permission matrix either way. With Supabase data, authorization is the
 * database's (RLS and functions), so no client-side guard is added. Call configProblems()
 * first: this assumes a valid configuration.
 */
export function createDataServices(
  mode = resolveDataMode(import.meta.env.VITE_DATA_MODE),
  authMode = resolveAuthMode(import.meta.env.VITE_AUTH_MODE),
): DataServices {
  if (mode === 'supabase') return createSupabaseServices();
  const demo = createMockServices();
  if (authMode === 'supabase') {
    return withPermissions({
      ...demo,
      auth: new SupabaseAuthService(getSupabaseClient),
      users: new SupabaseUserRepository(getSupabaseClient),
    });
  }
  return withPermissions(demo);
}
