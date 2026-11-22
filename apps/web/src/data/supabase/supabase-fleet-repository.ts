// TODO: SupabaseFleetRepository implements FleetRepository (table: fleets, column owner_name).
// - listWithStats: select fleets with a vehicles count (e.g. `select *, vehicles(count)` or a view).
// - remove: vehicles.fleet_id must use ON DELETE RESTRICT; map the FK violation (Postgres 23503)
//   to FleetHasVehiclesError.
export {};
