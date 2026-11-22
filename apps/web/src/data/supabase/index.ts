import type { DataServices } from '../types';

// TODO: Implement once the Supabase project exists.
// - Create the client with @supabase/supabase-js using VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
// - Use the anon key only. The service role key must never reach the frontend.
// - Authorization relies on RLS policies (enabled on every table).
// - Map snake_case columns to the camelCase domain types in src/domain.
// - Provide `files` (SupabaseFileStorage). Do not provide `demo`: reset is mock-only.
export function createSupabaseServices(): DataServices {
  throw new Error('Supabase data mode is not implemented yet. Use VITE_DATA_MODE=mock.');
}
