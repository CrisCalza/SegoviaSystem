// TODO: SupabaseFileStorage implements FileStorage (Storage bucket "vehicle-files", private, 10 MB,
// image/jpeg, image/png, image/webp, application/pdf).
// - Paths: {vehicle_id}/circulation-card/{uuid}-{name}, {vehicle_id}/photos/{uuid}-{name},
//   {vehicle_id}/plate/{uuid}-{name}, {vehicle_id}/parts/{part_id}/{uuid}-{name}.
//   Storage policies (only active fleet_admin) reject any other path (is_valid_vehicle_file_path).
// - put: upload with progress (TUS resumable upload or XHR); return StoredFileRef with id = path.
// - get: download (or a short-lived signed URL) for previews; the bucket is not public.
// - remove: storage.from('vehicle-files').remove([path]).
// - drainDeletions(): read public.storage_deletions (filled by triggers when rows are deleted or a
//   file is replaced), remove those objects, then delete the queue rows. Call it after every delete
//   or replace and once after sign-in; failures stay queued and are retried.
export {};
