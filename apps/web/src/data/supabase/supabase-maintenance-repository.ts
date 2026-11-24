// TODO: SupabaseMaintenanceRepository implements MaintenanceRepository (table: public.maintenances).
// - Columns: series_id, title, description, status ('scheduled' | 'completed' | 'cancelled'),
//   scheduled_on, recurrence_unit ('months' | null) + recurrence_every (1–24 | null), notes,
//   completed_on, mileage_km, cost, completion_notes. Map recurrence to { unit, every } | null.
// - listByVehicle: select where vehicle_id. listScheduled: where status = 'scheduled' order by
//   scheduled_on. Next maintenance per vehicle: view public.vehicle_next_maintenance.
// - create: insert (series_id defaults to a new uuid). update / cancel: plain update; the trigger
//   maintenances_only_scheduled_change raises P0001 'maintenance_not_scheduled' for done or
//   cancelled ones: map it to MaintenanceNotScheduledError.
// - complete: rpc public.complete_maintenance(p_maintenance_id, p_completed_on, p_mileage_km,
//   p_cost, p_notes, p_next_scheduled_on) -> { maintenance_id, next_id, odometer }.
//   The caller still computes p_next_scheduled_on with features/maintenances/dates.ts.
// - remove: delete; only rows, no files.
export {};
