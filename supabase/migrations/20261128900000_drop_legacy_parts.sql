-- =============================================================================
-- APLICAR AL FINAL (después de todas las demás migraciones de la corrida).
--
-- Drops the per-vehicle parts kept as legacy by phase B (20261127130000):
-- parts_legacy and part_attachments_legacy. docs/spec/05: "borrar parts_legacy al
-- cerrar la fase B, solo después de confirmar que nada las usa". Before running it:
--   select count(*) from public.parts_legacy;            -- only sample data
--   select count(*) from public.part_attachments_legacy;
-- (docs/ejecucion-final.md has the exact steps).
--
-- 1. The objects of the legacy attachments go to the deletion queue, so the app
--    (or the person, from the dashboard) removes them from Storage.
-- 2. The tables go, with their policies and triggers.
-- 3. Every function that named them is replaced without them: the deletion
--    queue, the storage path rule and private.is_file_referenced (which keeps
--    every current file table).
--
-- Safe to run more than once.
-- =============================================================================

do $$
begin
  if to_regclass('public.part_attachments_legacy') is not null then
    insert into public.storage_deletions (storage_path)
    select a.storage_path from public.part_attachments_legacy a
    where not exists (
      select 1 from public.storage_deletions d where d.storage_path = a.storage_path
    );
  end if;
end;
$$;

drop table if exists public.part_attachments_legacy;
drop table if exists public.parts_legacy;
drop function if exists public.part_attachments_check_file();

create or replace function public.queue_storage_deletion_from_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name in ('vehicle_photos', 'part_files', 'purchase_order_files') then
    insert into public.storage_deletions (storage_path) values (old.storage_path);
  end if;
  return old;
end;
$$;
revoke all on function public.queue_storage_deletion_from_row() from public, anon, authenticated;

-- Storage paths: the vehicle folders, the parts catalog folder and the purchases folder.
create or replace function public.is_valid_vehicle_file_path(object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[] := string_to_array(object_name, '/');
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if array_length(parts, 1) is distinct from 3 or coalesce(parts[3], '') = '' then
    return false;
  end if;
  if parts[1] = 'parts' then
    return parts[2] ~ uuid_pattern
      and exists (select 1 from public.parts p where p.id = parts[2]::uuid);
  end if;
  if parts[1] = 'purchases' then
    return parts[2] ~ uuid_pattern
      and exists (select 1 from public.purchase_orders o where o.id = parts[2]::uuid);
  end if;
  return parts[1] ~ uuid_pattern
    and parts[2] in ('circulation-card', 'photos', 'plate')
    and exists (select 1 from public.vehicles where id = parts[1]::uuid);
end;
$$;

-- Every column that points to a stored object (the invariant test checks it).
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
    or exists (select 1 from public.part_files pf where pf.storage_path = p_path)
    or exists (select 1 from public.purchase_order_files pof where pof.storage_path = p_path)
  );
$$;
