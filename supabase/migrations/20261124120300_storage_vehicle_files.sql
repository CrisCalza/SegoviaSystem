-- =============================================================================
-- Storage: private bucket "vehicle-files" (10 MB, JPG / PNG / WEBP / PDF).
--
-- Object paths, one folder per vehicle:
--   {vehicle_id}/circulation-card/{uuid}-{file name}
--   {vehicle_id}/photos/{uuid}-{file name}
--   {vehicle_id}/plate/{uuid}-{file name}
--   {vehicle_id}/parts/{part_id}/{uuid}-{file name}
--
-- Only an active fleet_admin can read, upload, replace or delete objects. Uploads
-- must use a valid path for an existing vehicle (and part). Deleting does not
-- require the vehicle to exist, so files of a deleted vehicle can still be removed
-- (the app drains public.storage_deletions after each delete).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vehicle-files',
  'vehicle-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- True when an object name follows the folder layout above for an existing vehicle / part.
-- SECURITY INVOKER: the caller must be able to see the vehicle (only fleet_admin can).
create function public.is_valid_vehicle_file_path(object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[] := string_to_array(object_name, '/');
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if array_length(parts, 1) is null or parts[1] !~ uuid_pattern then
    return false;
  end if;
  if not exists (select 1 from public.vehicles where id = parts[1]::uuid) then
    return false;
  end if;
  if parts[2] in ('circulation-card', 'photos', 'plate') then
    return array_length(parts, 1) = 3 and coalesce(parts[3], '') <> '';
  end if;
  if parts[2] = 'parts' then
    return array_length(parts, 1) = 4
      and parts[3] ~ uuid_pattern
      and coalesce(parts[4], '') <> ''
      and exists (
        select 1 from public.parts p
        where p.id = parts[3]::uuid and p.vehicle_id = parts[1]::uuid
      );
  end if;
  return false;
end;
$$;
revoke all on function public.is_valid_vehicle_file_path(text) from public, anon;
grant execute on function public.is_valid_vehicle_file_path(text) to authenticated;

create policy vehicle_files_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'vehicle-files' and (select public.is_fleet_admin()));

create policy vehicle_files_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vehicle-files'
    and (select public.is_fleet_admin())
    and public.is_valid_vehicle_file_path(name)
  );

create policy vehicle_files_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'vehicle-files' and (select public.is_fleet_admin()))
  with check (
    bucket_id = 'vehicle-files'
    and (select public.is_fleet_admin())
    and public.is_valid_vehicle_file_path(name)
  );

create policy vehicle_files_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'vehicle-files' and (select public.is_fleet_admin()));
