// TODO: SupabasePartRepository implements PartRepository (tables: public.parts, public.part_attachments).
// - parts: name, part_number, purchased_from, purchase_date (null ok), quantity numeric(10,2) > 0,
//   unit_cost numeric(12,2) >= 0 (null ok), notes. numeric comes back as string or number: convert.
// - listByVehicle with attachmentCount: `select *, part_attachments(count)` where vehicle_id.
// - part_attachments: kind ('invoice' | 'photo' | 'other'), storage_path, file_name, mime_type,
//   size_bytes. Path: {vehicle_id}/parts/{part_id}/{uuid}-{name}.
// - addAttachment: upload to Storage first, then insert the row; if the insert fails, remove the
//   uploaded object (nothing half-done, decision 28).
// - remove (part) / removeAttachment: delete the rows; the triggers queue the files in
//   public.storage_deletions, then call SupabaseFileStorage.drainDeletions().
export {};
