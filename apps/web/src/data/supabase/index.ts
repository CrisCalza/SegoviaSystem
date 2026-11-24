import type { DataServices } from '../types';

// TODO (next prompt): implement with the schema in supabase/migrations (see docs/data-model.md).
// - Create the client with @supabase/supabase-js using VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
// - Use the anon key only. The service role key must never reach the frontend.
// - Authorization relies on RLS: every table, view and RPC requires an active fleet_admin
//   (public.is_fleet_admin()). Other roles get 0 rows or error 42501.
// - Map snake_case columns to the camelCase domain types in src/domain.
//   Generated row types: src/types/database.ts (pnpm db:types).
// - Provide `files` (SupabaseFileStorage). Do not provide the mock `demo.reset`; instead expose
//   public.demo_vehicle_count() / public.delete_demo_vehicles() for the "Borrar vehículos de
//   ejemplo" button.
export function createSupabaseServices(): DataServices {
  throw new Error('Supabase data mode is not implemented yet. Use VITE_DATA_MODE=mock.');
}
