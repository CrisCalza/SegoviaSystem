// TODO: SupabaseFileStorage implements FileStorage using Supabase Storage.
// - put: upload with progress (resumable/TUS upload or XHR) to a private bucket; return StoredFileRef.
// - get: download (or create a short-lived signed URL) for previews.
// - remove: delete the object.
// - Storage policies must mirror table RLS (only fleet_admin can write).
export {};
