-- =============================================================================
-- Storage: undo your own upload when recording it fails.
--
-- The web uploads the object first and records the row after (vehicle card or
-- plate columns, vehicle_photos, part_attachments). When the row is refused
-- (photo_limit, a validation, a lost connection) the uploaded object must be
-- removed. An Operario has files.upload but not files.delete, and the queue
-- rule (vehicle_files_delete) only covers objects in storage_deletions, so the
-- rollback was silently denied and the object stayed orphaned.
--
-- New permissive DELETE policy, added to the existing ones (they combine with
-- OR). It lets the caller delete an object only when ALL of these hold:
--   * it is in the vehicle-files bucket;
--   * the caller uploaded it (owner_id = auth.uid());
--   * the caller has files.upload;
--   * it was uploaded less than one hour ago;
--   * no row references it (private.is_file_referenced).
-- A referenced object still needs files.delete or the queue, as before.
--
-- private.is_file_referenced is the single list of columns that point to
-- objects. Every phase that adds a file table (part_files, purchase_order_files)
-- replaces it, and the PGlite invariant test checks that every *_path column
-- is covered. Safe to run more than once.
-- =============================================================================

create schema if not exists private;

create or replace function private.is_file_referenced(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_path is not null and (
    exists (
      select 1 from public.vehicles v
      where v.circulation_card_path = p_path or v.plate_image_path = p_path
    )
    or exists (select 1 from public.vehicle_photos ph where ph.storage_path = p_path)
    or exists (select 1 from public.part_attachments pa where pa.storage_path = p_path)
  );
$$;
comment on function private.is_file_referenced(text) is
  'True when a row points to this vehicle-files object. Covers every *_path column; each file table added later must be included.';
revoke all on function private.is_file_referenced(text) from public, anon;
-- The storage policy below runs as the requesting user.
grant execute on function private.is_file_referenced(text) to authenticated;

drop policy if exists vehicle_files_delete_own_unreferenced on storage.objects;
create policy vehicle_files_delete_own_unreferenced on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'vehicle-files'
    and owner_id = (select auth.uid())::text
    and (select public.has_capability('files.upload'))
    and created_at > now() - interval '1 hour'
    and not private.is_file_referenced(name)
  );
