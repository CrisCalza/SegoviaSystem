-- =============================================================================
-- Roles and capabilities (phase 3).
--
-- Three internal roles use the web app: fleet_admin (Admin), manager (Jefatura)
-- and operator (Operario). driver, observer and the older operations value stay
-- reserved: they have no capabilities, so they get no access.
-- What each role may do lives in public.role_capabilities; has_capability(text)
-- is the single check used by every policy, RPC and Storage rule below.
--
--   capability            fleet_admin  manager  operator
--   data.read                  x          x        x
--   files.upload               x          x        x   (upload / replace card, plate, photos; mark primary)
--   parts.create / .edit       x          x        x   (attachments included; kind change = parts.edit)
--   maintenances.create/.edit  x          x        x   (edit, complete, cancel)
--   vehicles.create/.edit/.delete  x      x
--   files.delete               x          x            (remove a photo, attachment, card or plate)
--   parts.delete, maintenances.delete  x  x
--   fleets.manage, users.manage, demo.delete  x
--
-- Users are managed only through functions (list_users, assign_role,
-- set_user_active); direct writes to profiles are no longer possible.
--
-- Same rules as before: RLS on every table, explicit grants to "authenticated"
-- only, nothing for "anon", every function with a pinned search_path.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- a) Roles (the CHECK only grows: operations stays valid as a reserved role)
-- -----------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('fleet_admin', 'manager', 'operator', 'operations', 'driver', 'observer'));

comment on table public.profiles is
  'App user profile and role. Access comes from role_capabilities, only while is_active.';

-- -----------------------------------------------------------------------------
-- b) role_capabilities: the permission matrix (read-only through the API).
-- -----------------------------------------------------------------------------
create table public.role_capabilities (
  role text not null
    check (role in ('fleet_admin', 'manager', 'operator', 'operations', 'driver', 'observer')),
  capability text not null check (capability in (
    'data.read', 'fleets.manage',
    'vehicles.create', 'vehicles.edit', 'vehicles.delete',
    'files.upload', 'files.delete',
    'parts.create', 'parts.edit', 'parts.delete',
    'maintenances.create', 'maintenances.edit', 'maintenances.delete',
    'users.manage', 'demo.delete'
  )),
  primary key (role, capability)
);
comment on table public.role_capabilities is
  'Permission matrix: what each role may do. Mirrored in apps/web/src/domain/permissions.ts (a test compares both).';

insert into public.role_capabilities (role, capability)
select 'fleet_admin', c from unnest(array[
  'data.read', 'fleets.manage',
  'vehicles.create', 'vehicles.edit', 'vehicles.delete',
  'files.upload', 'files.delete',
  'parts.create', 'parts.edit', 'parts.delete',
  'maintenances.create', 'maintenances.edit', 'maintenances.delete',
  'users.manage', 'demo.delete'
]) as c
union all
select 'manager', c from unnest(array[
  'data.read',
  'vehicles.create', 'vehicles.edit', 'vehicles.delete',
  'files.upload', 'files.delete',
  'parts.create', 'parts.edit', 'parts.delete',
  'maintenances.create', 'maintenances.edit', 'maintenances.delete'
]) as c
union all
select 'operator', c from unnest(array[
  'data.read',
  'files.upload',
  'parts.create', 'parts.edit',
  'maintenances.create', 'maintenances.edit'
]) as c;

alter table public.role_capabilities enable row level security;
revoke all on table public.role_capabilities from public, anon, authenticated;
grant select on table public.role_capabilities to authenticated;

-- -----------------------------------------------------------------------------
-- c) has_capability / my_capabilities / assert_capability
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER so it can read profiles and role_capabilities without going
-- through their policies (which call it themselves); stable; search_path pinned.
create function public.has_capability(p_capability text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.role_capabilities rc on rc.role = p.role
    where p.id = (select auth.uid())
      and p.is_active
      and rc.capability = p_capability
  );
$$;
revoke all on function public.has_capability(text) from public, anon;
grant execute on function public.has_capability(text) to authenticated;
comment on function public.has_capability(text) is
  'True when the signed-in user has an active profile whose role has this capability. Used by every policy.';

create function public.my_capabilities()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select rc.capability
  from public.profiles p
  join public.role_capabilities rc on rc.role = p.role
  where p.id = (select auth.uid())
    and p.is_active
  order by rc.capability;
$$;
revoke all on function public.my_capabilities() from public, anon;
grant execute on function public.my_capabilities() to authenticated;
comment on function public.my_capabilities() is
  'Capabilities of the signed-in user (empty when inactive or without a role that has any).';

create policy role_capabilities_select on public.role_capabilities
  for select to authenticated
  using ((select public.has_capability('data.read')));

-- RPC guard: explicit 42501 instead of an empty result.
create function public.assert_capability(p_capability text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.has_capability(p_capability) then
    raise exception 'not_authorized' using errcode = '42501', detail = p_capability;
  end if;
end;
$$;
revoke all on function public.assert_capability(text) from public, anon;
grant execute on function public.assert_capability(text) to authenticated;

-- is_fleet_admin() stays (informational) but no policy or function uses it any more,
-- so it grants nothing by itself. To be removed in a later migration.
comment on function public.is_fleet_admin() is
  'Informational only: true for an active fleet_admin. Not used by any policy (see has_capability).';

-- -----------------------------------------------------------------------------
-- d) Policies: one per operation, by capability.
-- -----------------------------------------------------------------------------
drop policy profiles_admin_select on public.profiles;
drop policy profiles_admin_insert on public.profiles;
drop policy profiles_admin_update on public.profiles;
drop policy profiles_admin_delete on public.profiles;
-- Profiles are created by the auth trigger, removed with their auth user and
-- changed only through assign_role / set_user_active. Everyone reads their own.
revoke insert, update, delete on table public.profiles from authenticated;

-- Helper used only while this migration runs (dropped at the end).
create function public.create_capability_policies(
  target regclass, insert_cap text, update_cap text, delete_cap text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t text := (select c.relname from pg_class c where c.oid = target);
begin
  execute format('drop policy %I on %s', t || '_admin_select', target);
  execute format('drop policy %I on %s', t || '_admin_insert', target);
  execute format('drop policy %I on %s', t || '_admin_update', target);
  execute format('drop policy %I on %s', t || '_admin_delete', target);
  execute format(
    'create policy %I on %s for select to authenticated using ((select public.has_capability(%L)))',
    t || '_select', target, 'data.read');
  execute format(
    'create policy %I on %s for insert to authenticated with check ((select public.has_capability(%L)))',
    t || '_insert', target, insert_cap);
  execute format(
    'create policy %I on %s for update to authenticated using ((select public.has_capability(%L))) with check ((select public.has_capability(%L)))',
    t || '_update', target, update_cap, update_cap);
  execute format(
    'create policy %I on %s for delete to authenticated using ((select public.has_capability(%L)))',
    t || '_delete', target, delete_cap);
end;
$$;
revoke all on function public.create_capability_policies(regclass, text, text, text)
  from public, anon, authenticated;

select public.create_capability_policies('public.fleets', 'fleets.manage', 'fleets.manage', 'fleets.manage');
select public.create_capability_policies('public.parts', 'parts.create', 'parts.edit', 'parts.delete');
select public.create_capability_policies(
  'public.maintenances', 'maintenances.create', 'maintenances.edit', 'maintenances.delete');
-- Photos: add = files.upload, mark primary = files.upload (editing), remove = files.delete.
select public.create_capability_policies(
  'public.vehicle_photos', 'files.upload', 'files.upload', 'files.delete');
-- Attachments: add = files.upload, change kind = parts.edit, remove = files.delete.
select public.create_capability_policies(
  'public.part_attachments', 'files.upload', 'parts.edit', 'files.delete');

-- vehicles: update is allowed with vehicles.edit OR files.upload; the trigger
-- vehicles_guard_update below limits what files.upload alone may change.
drop policy vehicles_admin_select on public.vehicles;
drop policy vehicles_admin_insert on public.vehicles;
drop policy vehicles_admin_update on public.vehicles;
drop policy vehicles_admin_delete on public.vehicles;
create policy vehicles_select on public.vehicles
  for select to authenticated using ((select public.has_capability('data.read')));
create policy vehicles_insert on public.vehicles
  for insert to authenticated with check ((select public.has_capability('vehicles.create')));
create policy vehicles_update on public.vehicles
  for update to authenticated
  using ((select public.has_capability('vehicles.edit')) or (select public.has_capability('files.upload')))
  with check ((select public.has_capability('vehicles.edit')) or (select public.has_capability('files.upload')));
create policy vehicles_delete on public.vehicles
  for delete to authenticated using ((select public.has_capability('vehicles.delete')));

drop function public.create_capability_policies(regclass, text, text, text);

-- Photos and attachments: once created, only is_primary (photos) and kind
-- (attachments) can change. storage_path, names and sizes are immutable, so a
-- row can never be re-pointed to push another object into the deletion queue.
revoke update on table public.vehicle_photos from authenticated;
grant update (is_primary) on table public.vehicle_photos to authenticated;
revoke update on table public.part_attachments from authenticated;
grant update (kind) on table public.part_attachments to authenticated;

-- One row per object, and the object must already be uploaded (checked below).
create unique index vehicle_photos_storage_path_key on public.vehicle_photos (storage_path);
create unique index part_attachments_storage_path_key on public.part_attachments (storage_path);

-- Private schema for helpers that triggers and RPCs call with the caller's
-- privileges. The API does not expose it (PostgREST serves only "public").
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- File references: a path is accepted only when the object exists in the bucket,
-- sits in the right folder of this vehicle (or part) and is not already queued
-- for deletion. Applies to every role.
-- -----------------------------------------------------------------------------
create function private.assert_file_reference(p_path text, p_folder text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_path is null then
    return;
  end if;
  if p_path not like p_folder || '%' or p_path like '%/../%' then
    raise exception 'file_path_outside_folder' using errcode = '22023', detail = p_path;
  end if;
  -- The caller must see the object: Storage select requires data.read.
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'vehicle-files' and o.name = p_path
  ) then
    raise exception 'file_not_uploaded' using errcode = '22023', detail = p_path;
  end if;
  if exists (select 1 from public.storage_deletions d where d.storage_path = p_path) then
    raise exception 'file_queued_for_deletion' using errcode = '22023', detail = p_path;
  end if;
end;
$$;
revoke all on function private.assert_file_reference(text, text) from public, anon;
-- Triggers call it as the requesting user, so "authenticated" needs EXECUTE (not reachable from the API).
grant execute on function private.assert_file_reference(text, text) to authenticated;

create function public.vehicle_photos_check_file()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_file_reference(new.storage_path, new.vehicle_id::text || '/photos/');
  return new;
end;
$$;
revoke all on function public.vehicle_photos_check_file() from public, anon, authenticated;
create trigger vehicle_photos_check_file
  before insert on public.vehicle_photos
  for each row execute function public.vehicle_photos_check_file();

create function public.part_attachments_check_file()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  owner_vehicle uuid;
begin
  select vehicle_id into owner_vehicle from public.parts where id = new.part_id;
  perform private.assert_file_reference(
    new.storage_path, owner_vehicle::text || '/parts/' || new.part_id::text || '/');
  return new;
end;
$$;
revoke all on function public.part_attachments_check_file() from public, anon, authenticated;
create trigger part_attachments_check_file
  before insert on public.part_attachments
  for each row execute function public.part_attachments_check_file();

-- -----------------------------------------------------------------------------
-- vehicles_guard_update / vehicles_check_files
--
-- How the odometer bump is let through: the trigger looks at current_user, the
-- role that is executing the statement. Requests from the API always run as
-- "authenticated" (or "anon"), and a client cannot switch to another role.
-- Inside a SECURITY DEFINER function current_user is the function's owner
-- (the migration owner), so the only way to update a vehicle as someone other
-- than "authenticated" is through a definer function we wrote — today only
-- private.bump_vehicle_odometer. No session variable or setting is involved.
-- -----------------------------------------------------------------------------
create function public.vehicles_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  file_columns constant text[] := array[
    'circulation_card_path', 'circulation_card_file_name', 'circulation_card_mime_type',
    'circulation_card_size_bytes', 'circulation_card_uploaded_at', 'circulation_card_expires_on',
    'plate_image_path', 'plate_image_file_name', 'plate_image_mime_type',
    'plate_image_size_bytes', 'plate_image_uploaded_at', 'updated_at'
  ];
  changed text[];
begin
  -- Not an API request (migration, dashboard, or one of our definer functions).
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- Removing the card or the plate photo counts as deleting a file.
  if (old.circulation_card_path is not null and new.circulation_card_path is null)
     or (old.plate_image_path is not null and new.plate_image_path is null) then
    perform public.assert_capability('files.delete');
  end if;

  if public.has_capability('vehicles.edit') then
    return new;
  end if;

  -- files.upload only: just the card and plate columns may change.
  select coalesce(array_agg(n.key), '{}') into changed
  from jsonb_each(to_jsonb(new)) as n
  join jsonb_each(to_jsonb(old)) as o using (key)
  where n.value is distinct from o.value;

  if not changed <@ file_columns then
    raise exception 'not_authorized' using errcode = '42501', detail = 'vehicles.edit';
  end if;
  perform public.assert_capability('files.upload');
  return new;
end;
$$;
revoke all on function public.vehicles_guard_update() from public, anon, authenticated;

create trigger vehicles_guard_update
  before update on public.vehicles
  for each row execute function public.vehicles_guard_update();

-- New card / plate paths: inside this vehicle's folder, already uploaded, not queued.
create function public.vehicles_check_files()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.circulation_card_path is distinct from old.circulation_card_path then
    perform private.assert_file_reference(
      new.circulation_card_path, new.id::text || '/circulation-card/');
  end if;
  if tg_op = 'INSERT' or new.plate_image_path is distinct from old.plate_image_path then
    perform private.assert_file_reference(new.plate_image_path, new.id::text || '/plate/');
  end if;
  return new;
end;
$$;
revoke all on function public.vehicles_check_files() from public, anon, authenticated;

create trigger vehicles_check_files
  before insert or update of circulation_card_path, plate_image_path on public.vehicles
  for each row execute function public.vehicles_check_files();

-- -----------------------------------------------------------------------------
-- e) RPC functions
-- -----------------------------------------------------------------------------

-- Raises a vehicle's odometer, and nothing else. Called by complete_maintenance so
-- an Operario (maintenances.edit, no vehicles.edit) can record the mileage of a
-- finished maintenance. Only mileage_km, only upwards, only with maintenances.edit.
create function private.bump_vehicle_odometer(p_vehicle_id uuid, p_mileage_km integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_km integer;
begin
  if not public.has_capability('maintenances.edit') then
    raise exception 'not_authorized' using errcode = '42501', detail = 'maintenances.edit';
  end if;
  if p_mileage_km is null then
    return null;
  end if;
  select mileage_km into previous_km from public.vehicles where id = p_vehicle_id for update;
  if not found or p_mileage_km <= previous_km then
    return null;
  end if;
  update public.vehicles set mileage_km = p_mileage_km where id = p_vehicle_id;
  return jsonb_build_object('previous_km', previous_km, 'new_km', p_mileage_km);
end;
$$;
revoke all on function private.bump_vehicle_odometer(uuid, integer) from public, anon;
grant execute on function private.bump_vehicle_odometer(uuid, integer) to authenticated;

create or replace function public.complete_maintenance(
  p_maintenance_id uuid,
  p_completed_on date,
  p_mileage_km integer default null,
  p_cost numeric default null,
  p_notes text default null,
  p_next_scheduled_on date default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  m public.maintenances;
  next_id uuid;
  odometer jsonb;
begin
  perform public.assert_capability('maintenances.edit');

  if p_completed_on is null then
    raise exception 'completed_on_required' using errcode = '22023';
  end if;
  if p_completed_on > public.sv_today() then
    raise exception 'completed_on_in_future' using errcode = '22023';
  end if;

  select * into m from public.maintenances where id = p_maintenance_id for update;
  if not found then
    raise exception 'maintenance_not_found' using errcode = 'P0002';
  end if;
  if m.status <> 'scheduled' then
    raise exception 'maintenance_not_scheduled' using errcode = 'P0001';
  end if;

  update public.maintenances
  set status = 'completed',
      completed_on = p_completed_on,
      mileage_km = p_mileage_km,
      cost = p_cost,
      completion_notes = nullif(btrim(p_notes), '')
  where id = m.id;

  if m.recurrence_unit is not null and p_next_scheduled_on is not null then
    perform public.assert_capability('maintenances.create');
    insert into public.maintenances
      (vehicle_id, series_id, title, description, status, scheduled_on, recurrence_unit, recurrence_every)
    values
      (m.vehicle_id, m.series_id, m.title, m.description, 'scheduled', p_next_scheduled_on,
       m.recurrence_unit, m.recurrence_every)
    returning id into next_id;
  end if;

  odometer := private.bump_vehicle_odometer(m.vehicle_id, p_mileage_km);

  return jsonb_build_object('maintenance_id', m.id, 'next_id', next_id, 'odometer', odometer);
end;
$$;

create or replace function public.set_primary_vehicle_photo(p_photo_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_vehicle uuid;
begin
  perform public.assert_capability('files.upload');
  select vehicle_id into target_vehicle from public.vehicle_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;
  -- Serialize changes per vehicle (FOR UPDATE would need update rights on vehicles).
  perform pg_advisory_xact_lock(hashtext('vehicle_photos:' || target_vehicle::text));
  update public.vehicle_photos set is_primary = false
  where vehicle_id = target_vehicle and is_primary and id <> p_photo_id;
  update public.vehicle_photos set is_primary = true where id = p_photo_id;
  return target_vehicle;
end;
$$;

create or replace function public.remove_vehicle_photo(p_photo_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  removed public.vehicle_photos;
begin
  perform public.assert_capability('files.delete');
  select * into removed from public.vehicle_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtext('vehicle_photos:' || removed.vehicle_id::text));
  delete from public.vehicle_photos where id = p_photo_id;
  if removed.is_primary then
    update public.vehicle_photos set is_primary = true
    where id = (
      select id from public.vehicle_photos
      where vehicle_id = removed.vehicle_id
      order by created_at, id
      limit 1
    );
  end if;
  return removed.storage_path;
end;
$$;

create or replace function public.delete_demo_vehicles()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform public.assert_capability('demo.delete');
  with removed as (
    delete from public.vehicles where is_demo returning 1
  )
  select count(*) into deleted from removed;
  return deleted;
end;
$$;

create or replace function public.demo_vehicle_count()
returns integer
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  total integer;
begin
  perform public.assert_capability('demo.delete');
  select count(*) into total from public.vehicles where is_demo;
  return total;
end;
$$;

-- The photo-limit trigger locked the vehicle row with FOR UPDATE, which needs
-- update rights on vehicles; an advisory lock per vehicle serializes uploads instead.
create or replace function public.vehicle_photos_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  photo_count integer;
begin
  perform pg_advisory_xact_lock(hashtext('vehicle_photos:' || new.vehicle_id::text));
  select count(*) into photo_count from public.vehicle_photos where vehicle_id = new.vehicle_id;
  if photo_count >= 12 then
    raise exception 'photo_limit' using errcode = 'P0001', detail = 'max 12 photos per vehicle';
  end if;
  if photo_count = 0 then
    new.is_primary := true;
  end if;
  return new;
end;
$$;

drop function public.assert_fleet_admin();

-- -----------------------------------------------------------------------------
-- f) Storage (vehicle-files) and the deletion queue
-- -----------------------------------------------------------------------------
drop policy vehicle_files_admin_select on storage.objects;
drop policy vehicle_files_admin_insert on storage.objects;
drop policy vehicle_files_admin_update on storage.objects;
drop policy vehicle_files_admin_delete on storage.objects;

create policy vehicle_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'vehicle-files' and (select public.has_capability('data.read')));

create policy vehicle_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vehicle-files'
    and (select public.has_capability('files.upload'))
    and public.is_valid_vehicle_file_path(name)
  );

-- Overwriting or moving an object destroys its old content, so it counts as
-- deleting. The app always uploads to a new path (replacing = new object + queue).
create policy vehicle_files_update on storage.objects
  for update to authenticated
  using (bucket_id = 'vehicle-files' and (select public.has_capability('files.delete')))
  with check (
    bucket_id = 'vehicle-files'
    and (select public.has_capability('files.delete'))
    and public.is_valid_vehicle_file_path(name)
  );

-- files.delete, or the object is in the queue because its row was deleted or
-- replaced through the rules above (so an Operario can finish a replacement).
create policy vehicle_files_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'vehicle-files'
    and (
      (select public.has_capability('files.delete'))
      or (
        (select public.has_capability('data.read'))
        and exists (select 1 from public.storage_deletions d where d.storage_path = name)
      )
    )
  );

-- Queue: only the triggers write to it. Anyone who can read data can see it (to
-- drain it after their own replacement or cascade), and a row can be removed only
-- once its object is gone from the bucket.
drop policy storage_deletions_admin_select on public.storage_deletions;
drop policy storage_deletions_admin_delete on public.storage_deletions;
create policy storage_deletions_select on public.storage_deletions
  for select to authenticated
  using ((select public.has_capability('data.read')));
create policy storage_deletions_delete on public.storage_deletions
  for delete to authenticated
  using (
    (select public.has_capability('data.read'))
    and not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'vehicle-files' and o.name = storage_deletions.storage_path
    )
  );

-- -----------------------------------------------------------------------------
-- g) User management: functions only (users.manage), with an audit table.
-- -----------------------------------------------------------------------------
create table public.role_changes (
  id uuid primary key default gen_random_uuid(),
  changed_by uuid not null references auth.users (id) on delete cascade,
  target_user uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('assign_role', 'set_active')),
  role_before text not null,
  role_after text not null,
  active_before boolean not null,
  active_after boolean not null,
  changed_at timestamptz not null default now()
);
comment on table public.role_changes is
  'Audit of role and active changes made with assign_role / set_user_active. Written only by those functions.';
create index role_changes_target_user_idx on public.role_changes (target_user, changed_at);

alter table public.role_changes enable row level security;
revoke all on table public.role_changes from public, anon, authenticated;
grant select on table public.role_changes to authenticated;
create policy role_changes_select on public.role_changes
  for select to authenticated
  using ((select public.has_capability('users.manage')));

create function public.list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  role text,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_capability('users.manage');
  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.full_name, u.email;
end;
$$;
revoke all on function public.list_users() from public, anon;
grant execute on function public.list_users() to authenticated;

-- Shared checks: lock (no two admins demoting each other at once), load the
-- target, and refuse to leave the system without an active Admin.
create function public.change_user_access(p_user_id uuid, p_role text, p_active boolean, p_action text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.profiles;
  updated public.profiles;
  other_admins integer;
begin
  perform public.assert_capability('users.manage');
  perform pg_advisory_xact_lock(hashtext('public.change_user_access'));

  select * into target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if target.role = 'fleet_admin' and target.is_active
     and (p_role <> 'fleet_admin' or not p_active) then
    select count(*) into other_admins
    from public.profiles
    where role = 'fleet_admin' and is_active and id <> p_user_id;
    if other_admins = 0 then
      raise exception 'last_active_admin' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles set role = p_role, is_active = p_active
  where id = p_user_id
  returning * into updated;

  insert into public.role_changes
    (changed_by, target_user, action, role_before, role_after, active_before, active_after)
  values
    ((select auth.uid()), p_user_id, p_action, target.role, p_role, target.is_active, p_active);

  return updated;
end;
$$;
revoke all on function public.change_user_access(uuid, text, boolean, text) from public, anon, authenticated;

-- Only the three internal roles can be assigned from the app.
create function public.assign_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_active boolean;
begin
  perform public.assert_capability('users.manage');
  if p_role is null or p_role not in ('fleet_admin', 'manager', 'operator') then
    raise exception 'invalid_role' using errcode = '22023', detail = coalesce(p_role, 'null');
  end if;
  select is_active into current_active from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  perform public.change_user_access(p_user_id, p_role, current_active, 'assign_role');
end;
$$;
revoke all on function public.assign_role(uuid, text) from public, anon;
grant execute on function public.assign_role(uuid, text) to authenticated;

create function public.set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_role_name text;
begin
  perform public.assert_capability('users.manage');
  if p_active is null then
    raise exception 'invalid_active' using errcode = '22023';
  end if;
  select role into current_role_name from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  perform public.change_user_access(p_user_id, current_role_name, p_active, 'set_active');
end;
$$;
revoke all on function public.set_user_active(uuid, boolean) from public, anon;
grant execute on function public.set_user_active(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- Safety net: no policy may still rely on is_fleet_admin().
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname in ('public', 'storage')
      and (coalesce(qual, '') like '%is_fleet_admin%' or coalesce(with_check, '') like '%is_fleet_admin%')
  ) then
    raise exception 'a policy still uses is_fleet_admin()';
  end if;
end;
$$;
