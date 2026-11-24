// TODO: SupabaseFleetRepository implements FleetRepository (table: public.fleets).
// - list / getById / create / update: public.fleets (name, owner_name, description).
// - listWithStats: view public.fleets_with_stats (vehicle_count).
// - remove: vehicles.fleet_id is ON DELETE RESTRICT; map the FK violation (Postgres 23503)
//   to FleetHasVehiclesError.
// - Alerts per fleet: view public.fleet_maintenance_alerts (overdue_count, due_soon_count).
export {};
