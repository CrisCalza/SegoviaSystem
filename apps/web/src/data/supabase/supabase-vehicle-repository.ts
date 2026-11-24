// TODO: SupabaseVehicleRepository implements VehicleRepository (table: vehicles).
// - listByFleet / listAll / getById: select from vehicles (RLS limits rows by role).
// - isPlateTaken / isInternalCodeTaken: query with ilike on the normalized value, excluding the id.
//   Back it with UNIQUE indexes on upper(plate) and upper(internal_code).
// - create / update: map unique-violation errors (Postgres 23505) to DuplicateValueError('plate' | 'internalCode').
// - update may change fleet_id (moving a vehicle to another fleet).
// - remove: FK ON DELETE CASCADE for parts, part_attachments, maintenances and vehicle_photos; also delete
//   from Storage the circulation card, the plate image, every truck photo and every part attachment file
//   of the vehicle (a FK cascade only removes rows).
// - setCirculationCard: upload to Storage (bucket "circulation-cards") with progress,
//   update circulation_card_* columns, then delete the previous object.
// - removeCirculationCard: delete the Storage object and clear the columns.
// - Truck photos: table vehicle_photos (id, vehicle_id FK ON DELETE CASCADE, file columns, is_primary,
//   created_at) with RLS. A partial UNIQUE index on (vehicle_id) WHERE is_primary keeps one primary.
//   Enforce MAX_VEHICLE_PHOTOS (12) in a BEFORE INSERT trigger and map it to PhotoLimitError.
//   addPhoto: upload to Storage (bucket "vehicle-photos", path <vehicle_id>/<uuid>) with progress, then
//   insert the row (is_primary when it is the first). If the insert fails, delete the uploaded object.
//   removePhoto / setPrimaryPhoto: RPC functions so reassigning the primary photo is transactional;
//   removePhoto deletes the Storage object afterwards.
// - Plate image: plate_image_* columns on vehicles (bucket "plate-images"). setPlateImage uploads,
//   updates the columns, then deletes the previous object; removePlateImage deletes and clears.
export {};
