import { createMockServices } from './mock';
import { createSupabaseServices } from './supabase';
import type { DataServices } from './types';

export type DataMode = 'mock' | 'supabase';

export function resolveDataMode(raw: string | undefined): DataMode {
  return raw === 'supabase' ? 'supabase' : 'mock';
}

/** Picks the implementation from VITE_DATA_MODE (default: mock). */
export function createDataServices(
  mode = resolveDataMode(import.meta.env.VITE_DATA_MODE),
): DataServices {
  return mode === 'supabase' ? createSupabaseServices() : createMockServices();
}
