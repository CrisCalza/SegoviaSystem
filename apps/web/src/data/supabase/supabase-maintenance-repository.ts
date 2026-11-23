// TODO: SupabaseMaintenanceRepository implements MaintenanceRepository (table: maintenances).
//
// Schema notes for the migration (see docs/decisions.md):
// - status text CHECK (status IN ('scheduled', 'completed', 'cancelled')); "Próximo"/"Vencido" are
//   derived in the client from scheduled_on and today in America/El_Salvador.
// - scheduled_on date NOT NULL; completed_on date NULL; mileage_km integer NULL; cost numeric(12,2) NULL.
// - series_id uuid NOT NULL (groups the occurrences of a repeating maintenance).
// - recurrence: recurrence_unit text NULL CHECK (recurrence_unit IN ('months')) and
//   recurrence_every smallint NULL CHECK (recurrence_every BETWEEN 1 AND 24). Adding mileage-based
//   recurrence later = new unit value ('km') + a check on its range.
// - vehicle_id FK to vehicles ON DELETE CASCADE. RLS enabled.
//
// Behavior to keep from the mock:
// - listScheduled: `status = 'scheduled'`, ordered by scheduled_on. For fleet/vehicle alerts consider
//   a view with the next scheduled maintenance per vehicle and overdue/due-soon counts per fleet.
// - update / cancel / complete only for status = 'scheduled' (map to MaintenanceNotScheduledError).
// - complete: one RPC `complete_maintenance(id, completed_on, mileage_km, cost, notes, next_scheduled_on)`
//   in a transaction: mark done, insert the next occurrence (same series, title, description,
//   recurrence; no notes) and raise vehicles.mileage_km when the reported mileage is higher.
export {};
