// TODO: SupabaseVehicleRepository implements VehicleRepository (table: vehicles).
// - listByFleet / listAll / getById: select from vehicles (RLS limits rows by role).
// - isPlateTaken / isInternalCodeTaken: query with ilike on the normalized value, excluding the id.
//   Back it with UNIQUE indexes on upper(plate) and upper(internal_code).
// - create / update: map unique-violation errors (Postgres 23505) to DuplicateValueError('plate' | 'internalCode').
// - update may change fleet_id (moving a vehicle to another fleet).
// - remove: FK ON DELETE CASCADE for parts, part_attachments and maintenances; also delete from Storage
//   the circulation card and every part attachment file of the vehicle (a FK cascade only removes rows).
// - setCirculationCard: upload to Storage (bucket "circulation-cards") with progress,
//   update circulation_card_* columns, then delete the previous object.
// - removeCirculationCard: delete the Storage object and clear the columns.
export {};
