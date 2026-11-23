// TODO: SupabasePartRepository implements PartRepository (tables: parts, part_attachments).
//
// Schema notes for the migration (see docs/decisions.md, decision 27):
// - parts.quantity: numeric(10, 2) NOT NULL CHECK (quantity > 0)  -- up to 2 decimals (e.g. 4.5 liters).
// - parts.unit_cost: numeric(12, 2) NULL CHECK (unit_cost >= 0)  -- may be empty.
// - parts.purchase_date: date NULL                               -- may be empty.
// - parts.name, parts.purchased_from: text NOT NULL; parts.part_number, parts.notes: text NULL.
// - parts.vehicle_id: FK to vehicles ON DELETE CASCADE.
// - part_attachments: id, part_id (FK ON DELETE CASCADE), kind ('invoice' | 'photo' | 'other'),
//   storage_path, file_name, mime_type, size_bytes, created_at.
// - RLS enabled on both tables.
//
// Behavior to keep from the mock:
// - listByVehicle returns attachmentCount (e.g. `select *, part_attachments(count)`).
// - addAttachment uploads to Storage first, then inserts the row; on insert failure delete the object.
// - remove / removeAttachment must also delete the Storage objects (a FK cascade only removes rows):
//   do it in the client after the delete, or with a database trigger / Edge Function.
export {};
