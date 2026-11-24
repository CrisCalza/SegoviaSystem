-- =============================================================================
-- Fleet data: fleets, vehicles, vehicle_photos, parts, part_attachments,
-- maintenances and the storage_deletions queue.
--
-- Every table: uuid primary key, created_at / updated_at (trigger), RLS enabled,
-- privileges only for "authenticated", and one policy per operation that requires
-- an active fleet_admin. No other role has access for now; "anon" has no grants.
--
-- Files live in the private bucket "vehicle-files" (see the storage migration).
-- Tables keep the object path plus the file metadata the app shows (name, type,
-- size, upload date), so a record never needs to read storage.objects.
-- =============================================================================

-- Reusable: applies the "fleet_admin can do everything" policy set to a table.
create function public.create_fleet_admin_policies(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t text := target::text;
  base text := replace(replace(target::text, 'public.', ''), '"', '');
begin
  execute format(
    'create policy %I on %s for select to authenticated using ((select public.is_fleet_admin()))',
    base || '_admin_select', t);
  execute format(
    'create policy %I on %s for insert to authenticated with check ((select public.is_fleet_admin()))',
    base || '_admin_insert', t);
  execute format(
    'create policy %I on %s for update to authenticated using ((select public.is_fleet_admin())) with check ((select public.is_fleet_admin()))',
    base || '_admin_update', t);
  execute format(
    'create policy %I on %s for delete to authenticated using ((select public.is_fleet_admin()))',
    base || '_admin_delete', t);
end;
$$;
revoke all on function public.create_fleet_admin_policies(regclass) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- fleets
-- -----------------------------------------------------------------------------
create table public.fleets (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(name) <= 60),
  owner_name text not null check (btrim(owner_name) <> '' and char_length(owner_name) <= 120),
  description text check (char_length(description) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.fleets is 'Fleets; each one belongs to a different owner.';

create trigger fleets_set_updated_at
  before update on public.fleets
  for each row execute function public.set_updated_at();

alter table public.fleets enable row level security;
revoke all on table public.fleets from public, anon, authenticated;
grant select, insert, update, delete on table public.fleets to authenticated;
select public.create_fleet_admin_policies('public.fleets');

-- -----------------------------------------------------------------------------
-- vehicles
-- -----------------------------------------------------------------------------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  -- RESTRICT: a fleet that still has vehicles cannot be deleted (decision 17).
  fleet_id uuid not null references public.fleets (id) on delete restrict,
  internal_code text not null
    check (char_length(internal_code) between 1 and 20 and internal_code = public.normalize_code(internal_code)),
  plate text not null
    check (char_length(plate) between 1 and 15 and plate = public.normalize_code(plate)),
  vin text check (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  brand text not null check (btrim(brand) <> '' and char_length(brand) <= 40),
  model text not null check (btrim(model) <> '' and char_length(model) <= 40),
  year smallint not null check (year between 1980 and 2100),
  color text check (char_length(color) <= 30),
  type text not null
    check (type in ('truck', 'refrigerated_truck', 'van', 'pickup', 'motorcycle')),
  fuel_type text not null check (fuel_type in ('diesel', 'gasoline', 'hybrid', 'electric')),
  mileage_km integer not null default 0 check (mileage_km between 0 and 9999999),
  status text not null default 'available'
    check (status in ('available', 'in_shop', 'out_of_service')),
  notes text check (char_length(notes) <= 1000),
  -- Sample vehicles from supabase/seed.sql; delete_demo_vehicles() removes them.
  is_demo boolean not null default false,

  -- Circulation card (photo or PDF): {vehicle_id}/circulation-card/...
  circulation_card_expires_on date,
  circulation_card_path text,
  circulation_card_file_name text,
  circulation_card_mime_type text,
  circulation_card_size_bytes integer,
  circulation_card_uploaded_at timestamptz,

  -- Plate photo (image only): {vehicle_id}/plate/...
  plate_image_path text,
  plate_image_file_name text,
  plate_image_mime_type text,
  plate_image_size_bytes integer,
  plate_image_uploaded_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- File metadata is all-or-nothing, and the path must belong to this vehicle's folder.
  constraint vehicles_circulation_card_file check (
    (circulation_card_path is null
      and circulation_card_file_name is null and circulation_card_mime_type is null
      and circulation_card_size_bytes is null and circulation_card_uploaded_at is null)
    or (circulation_card_path like id::text || '/circulation-card/%'
      and circulation_card_file_name is not null
      and circulation_card_mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
      and circulation_card_size_bytes between 1 and 10485760
      and circulation_card_uploaded_at is not null)
  ),
  constraint vehicles_plate_image_file check (
    (plate_image_path is null
      and plate_image_file_name is null and plate_image_mime_type is null
      and plate_image_size_bytes is null and plate_image_uploaded_at is null)
    or (plate_image_path like id::text || '/plate/%'
      and plate_image_file_name is not null
      and plate_image_mime_type in ('image/jpeg', 'image/png', 'image/webp')
      and plate_image_size_bytes between 1 and 10485760
      and plate_image_uploaded_at is not null)
  )
);
comment on table public.vehicles is 'Vehicles. Plate and internal code are unique across all fleets.';
comment on column public.vehicles.is_demo is 'Sample vehicle loaded by seed.sql; removed with delete_demo_vehicles().';

-- Plate and internal code: unique across the whole database (the mock checks every vehicle).
create unique index vehicles_plate_key on public.vehicles (plate);
create unique index vehicles_internal_code_key on public.vehicles (internal_code);
create index vehicles_fleet_id_idx on public.vehicles (fleet_id);
create index vehicles_is_demo_idx on public.vehicles (id) where is_demo;

-- Stores plate / internal code / VIN normalized (uppercase, trimmed, single spaces).
create function public.normalize_vehicle_codes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.internal_code := public.normalize_code(new.internal_code);
  new.plate := public.normalize_code(new.plate);
  new.vin := nullif(upper(btrim(new.vin)), '');
  return new;
end;
$$;
revoke all on function public.normalize_vehicle_codes() from public, anon, authenticated;

create trigger vehicles_normalize_codes
  before insert or update of internal_code, plate, vin on public.vehicles
  for each row execute function public.normalize_vehicle_codes();

create trigger vehicles_set_updated_at
  before update on public.vehicles
  for each row execute function public.set_updated_at();

alter table public.vehicles enable row level security;
revoke all on table public.vehicles from public, anon, authenticated;
grant select, insert, update, delete on table public.vehicles to authenticated;
select public.create_fleet_admin_policies('public.vehicles');

-- -----------------------------------------------------------------------------
-- vehicle_photos: up to 12 per vehicle, exactly one primary when there are photos.
-- -----------------------------------------------------------------------------
create table public.vehicle_photos (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  storage_path text not null,
  file_name text not null check (btrim(file_name) <> ''),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_photos_path_in_vehicle_folder
    check (storage_path like vehicle_id::text || '/photos/%')
);
comment on table public.vehicle_photos is
  'Truck photos (max 12 per vehicle). The primary one is the list thumbnail.';

-- Only one primary photo per vehicle.
create unique index vehicle_photos_one_primary on public.vehicle_photos (vehicle_id) where is_primary;
create index vehicle_photos_vehicle_id_idx on public.vehicle_photos (vehicle_id, created_at);

-- Max 12 photos (decision 50); the first photo of a vehicle becomes the primary one.
create function public.vehicle_photos_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  photo_count integer;
begin
  -- Lock the vehicle so parallel uploads are counted one after another.
  perform 1 from public.vehicles where id = new.vehicle_id for update;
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
revoke all on function public.vehicle_photos_before_insert() from public, anon, authenticated;

create trigger vehicle_photos_limit_and_first_primary
  before insert on public.vehicle_photos
  for each row execute function public.vehicle_photos_before_insert();

create trigger vehicle_photos_set_updated_at
  before update on public.vehicle_photos
  for each row execute function public.set_updated_at();

alter table public.vehicle_photos enable row level security;
revoke all on table public.vehicle_photos from public, anon, authenticated;
grant select, insert, update, delete on table public.vehicle_photos to authenticated;
select public.create_fleet_admin_policies('public.vehicle_photos');

-- -----------------------------------------------------------------------------
-- parts (decision 27)
-- -----------------------------------------------------------------------------
create table public.parts (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 80),
  part_number text check (char_length(part_number) <= 40),
  purchased_from text not null check (btrim(purchased_from) <> '' and char_length(purchased_from) <= 80),
  purchase_date date,
  -- Up to 2 decimals (e.g. 4.5 liters), greater than 0.
  quantity numeric(10, 2) not null check (quantity > 0),
  -- USD, optional, 0 or more.
  unit_cost numeric(12, 2) check (unit_cost >= 0),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.parts is 'Parts bought for a vehicle.';

create index parts_vehicle_id_idx on public.parts (vehicle_id, purchase_date);

create trigger parts_set_updated_at
  before update on public.parts
  for each row execute function public.set_updated_at();

alter table public.parts enable row level security;
revoke all on table public.parts from public, anon, authenticated;
grant select, insert, update, delete on table public.parts to authenticated;
select public.create_fleet_admin_policies('public.parts');

-- -----------------------------------------------------------------------------
-- part_attachments: invoices, photos or other documents of a part.
-- -----------------------------------------------------------------------------
create table public.part_attachments (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.parts (id) on delete cascade,
  kind text not null check (kind in ('invoice', 'photo', 'other')),
  storage_path text not null,
  file_name text not null check (btrim(file_name) <> ''),
  mime_type text not null
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- {vehicle_id}/parts/{part_id}/...
  constraint part_attachments_path_in_part_folder
    check (storage_path like '%/parts/' || part_id::text || '/%')
);
comment on table public.part_attachments is 'Files attached to a part (invoice, photo or other).';

create index part_attachments_part_id_idx on public.part_attachments (part_id);

create trigger part_attachments_set_updated_at
  before update on public.part_attachments
  for each row execute function public.set_updated_at();

alter table public.part_attachments enable row level security;
revoke all on table public.part_attachments from public, anon, authenticated;
grant select, insert, update, delete on table public.part_attachments to authenticated;
select public.create_fleet_admin_policies('public.part_attachments');

-- -----------------------------------------------------------------------------
-- maintenances (decisions 40–44)
-- -----------------------------------------------------------------------------
create table public.maintenances (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  -- Groups the occurrences of a repeating maintenance (its history).
  series_id uuid not null default gen_random_uuid(),
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  description text check (char_length(description) <= 500),
  -- "Próximo" and "Vencido" are derived from scheduled + scheduled_on (see the views).
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  scheduled_on date not null,
  -- Recurrence: both null (does not repeat) or both set. Only months today (1–24);
  -- mileage later = add 'km' to the unit check plus a range check for it.
  recurrence_unit text check (recurrence_unit in ('months')),
  recurrence_every smallint,
  notes text check (char_length(notes) <= 1000),
  -- Filled when marked as done:
  completed_on date,
  mileage_km integer check (mileage_km between 0 and 9999999),
  cost numeric(12, 2) check (cost >= 0),
  completion_notes text check (char_length(completion_notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint maintenances_recurrence_pair
    check ((recurrence_unit is null) = (recurrence_every is null)),
  constraint maintenances_recurrence_months_range
    check (recurrence_unit is distinct from 'months' or recurrence_every between 1 and 24),
  constraint maintenances_completed_has_date
    check ((status = 'completed') = (completed_on is not null))
);
comment on table public.maintenances is
  'Scheduled, completed and cancelled maintenances. Completing goes through complete_maintenance().';

create index maintenances_vehicle_id_idx on public.maintenances (vehicle_id);
create index maintenances_series_id_idx on public.maintenances (series_id);
create index maintenances_scheduled_on_idx on public.maintenances (scheduled_on)
  where status = 'scheduled';

-- Only scheduled maintenances can change (decision 44): done and cancelled ones can only be deleted.
create function public.maintenances_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'scheduled' then
    raise exception 'maintenance_not_scheduled' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.maintenances_guard_update() from public, anon, authenticated;

create trigger maintenances_only_scheduled_change
  before update on public.maintenances
  for each row execute function public.maintenances_guard_update();

create trigger maintenances_set_updated_at
  before update on public.maintenances
  for each row execute function public.set_updated_at();

alter table public.maintenances enable row level security;
revoke all on table public.maintenances from public, anon, authenticated;
grant select, insert, update, delete on table public.maintenances to authenticated;
select public.create_fleet_admin_policies('public.maintenances');

-- -----------------------------------------------------------------------------
-- storage_deletions: files whose record is gone (or was replaced) and that the
-- adapter must remove from Storage. SQL cannot delete Storage objects and a FK
-- cascade only removes rows, so triggers queue the paths here and the adapter
-- drains the queue explicitly (see docs/data-model.md). Append-only: no updated_at.
-- -----------------------------------------------------------------------------
create table public.storage_deletions (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null,
  created_at timestamptz not null default now()
);
comment on table public.storage_deletions is
  'Queue of vehicle-files objects to delete. Filled by triggers; drained by the app after each delete.';

alter table public.storage_deletions enable row level security;
revoke all on table public.storage_deletions from public, anon, authenticated;
-- Rows are written by SECURITY DEFINER triggers; the app only reads and deletes them.
grant select, delete on table public.storage_deletions to authenticated;

create policy storage_deletions_admin_select on public.storage_deletions
  for select to authenticated
  using ((select public.is_fleet_admin()));
create policy storage_deletions_admin_delete on public.storage_deletions
  for delete to authenticated
  using ((select public.is_fleet_admin()));

-- Queue helpers. SECURITY DEFINER so the path is always queued, even from a cascade.
create function public.queue_storage_deletion_from_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name in ('vehicle_photos', 'part_attachments') then
    insert into public.storage_deletions (storage_path) values (old.storage_path);
  end if;
  return old;
end;
$$;
revoke all on function public.queue_storage_deletion_from_row() from public, anon, authenticated;

create function public.queue_vehicle_file_deletions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.storage_deletions (storage_path)
    select p from unnest(array[old.circulation_card_path, old.plate_image_path]) as p
    where p is not null;
    return old;
  end if;
  -- UPDATE: a replaced or removed card / plate photo leaves its old object behind.
  if old.circulation_card_path is not null
     and old.circulation_card_path is distinct from new.circulation_card_path then
    insert into public.storage_deletions (storage_path) values (old.circulation_card_path);
  end if;
  if old.plate_image_path is not null
     and old.plate_image_path is distinct from new.plate_image_path then
    insert into public.storage_deletions (storage_path) values (old.plate_image_path);
  end if;
  return new;
end;
$$;
revoke all on function public.queue_vehicle_file_deletions() from public, anon, authenticated;

create trigger vehicle_photos_queue_file_deletion
  after delete on public.vehicle_photos
  for each row execute function public.queue_storage_deletion_from_row();

create trigger part_attachments_queue_file_deletion
  after delete on public.part_attachments
  for each row execute function public.queue_storage_deletion_from_row();

create trigger vehicles_queue_file_deletions_on_delete
  after delete on public.vehicles
  for each row execute function public.queue_vehicle_file_deletions();

create trigger vehicles_queue_file_deletions_on_update
  after update of circulation_card_path, plate_image_path on public.vehicles
  for each row execute function public.queue_vehicle_file_deletions();

-- The policy helper was only needed while creating the tables.
drop function public.create_fleet_admin_policies(regclass);
