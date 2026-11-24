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

/**
 * Picks the implementation from VITE_DATA_MODE (default: mock) and VITE_AUTH_MODE (default:
 * mock). With demo data, the login can still be real Supabase Auth: then the session, the
 * capabilities and the Usuarios screen come from Supabase, and the demo data applies the
 * signed-in user's permission matrix either way.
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
