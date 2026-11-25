// TODO: SupabaseVehicleRepository implements VehicleRepository (table: public.vehicles).
// - listByFleet / listAll / getById: public.vehicles plus public.vehicle_photos (photos, oldest
//   first). Map circulation_card_* and plate_image_* columns to StoredFileRef | null.
// - isPlateTaken / isInternalCodeTaken: compare with the normalized value (normalize_code rule:
//   trim, single spaces, uppercase) excluding the id; plate and internal_code are UNIQUE across all
//   fleets and stored normalized by the trigger vehicles_normalize_codes.
// - create / update: map unique violations (23505 on vehicles_plate_key / vehicles_internal_code_key)
//   to DuplicateValueError('plate' | 'internalCode'). update may change fleet_id.
// - remove: delete the row; FK cascades remove vehicle_photos, parts, part_attachments and
//   maintenances, and triggers queue every file in public.storage_deletions. Then call
//   SupabaseFileStorage.drainDeletions().
// - setCirculationCard / setPlateImage: upload to {vehicle_id}/circulation-card/... or
//   {vehicle_id}/plate/..., then update the circulation_card_* / plate_image_* columns (path,
//   file_name, mime_type, size_bytes, uploaded_at). The old object is queued by the trigger
//   vehicles_queue_file_deletions_on_update; drain the queue.
// - removeCirculationCard / removePlateImage: set the five columns to null; drain the queue.
// - addPhoto: upload to {vehicle_id}/photos/..., then insert into public.vehicle_photos (the trigger
//   makes the first photo primary and raises P0001 'photo_limit' past 12: map to PhotoLimitError
//   and remove the uploaded object).
// - setPrimaryPhoto: rpc public.set_primary_vehicle_photo(p_photo_id).
// - removePhoto: rpc public.remove_vehicle_photo(p_photo_id) (reassigns the primary), then drain.
// - Demo vehicles: rpc public.demo_vehicle_count() and public.delete_demo_vehicles().
export {};
// Phase A changes:
// - brand / model no longer exist on public.vehicles: read them with
//   `select *, vehicle_models(brand, model)` and write model_id (modelId).
// - moveToFleet: one statement, `update vehicles set fleet_id = $fleet where id in (...)`
//   (vehicles.edit; all or nothing).
