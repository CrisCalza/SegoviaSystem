-- =============================================================================
-- Phase B (docs/spec, migration 3): parts catalog, suppliers, branches,
-- salespeople with rotation, parts by supplier. Process 8.
--
-- a) The per-vehicle parts become legacy: parts -> parts_legacy and
--    part_attachments -> part_attachments_legacy (with their indexes). They keep
--    their data, policies and triggers until 20261128900000_drop_legacy_parts,
--    the last migration of the run ("aplicar al final").
-- b) Every function that named the old tables is replaced so it keeps working on
--    the legacy ones: the attachment file check, the deletion queue, the storage
--    path rule and private.is_file_referenced (which now also covers part_files).
-- c) New capability suppliers.manage (Admin and Jefatura).
-- d) New tables, one policy per operation with has_capability, as in
--    docs/spec/03-permisos.md. salesperson_assignments changes only through
--    move_salesperson (security definer, suppliers.manage inside).
-- e) Storage: catalog part files live in parts/{part_id}/{uuid}-{name}.
--
-- Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- a) Legacy per-vehicle parts.
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.parts_legacy') is null and to_regclass('public.parts') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'parts' and column_name = 'vehicle_id'
     ) then
    alter table public.parts rename to parts_legacy;
    alter index if exists public.parts_pkey rename to parts_legacy_pkey;
    alter index if exists public.parts_vehicle_id_idx rename to parts_legacy_vehicle_id_idx;
    comment on table public.parts_legacy is
      'LEGACY per-vehicle parts (before the phase B catalog). Read-only history; dropped by 20261128900000_drop_legacy_parts.';
  end if;
  if to_regclass('public.part_attachments_legacy') is null
     and to_regclass('public.part_attachments') is not null then
    alter table public.part_attachments rename to part_attachments_legacy;
    alter index if exists public.part_attachments_pkey rename to part_attachments_legacy_pkey;
    alter index if exists public.part_attachments_part_id_idx
      rename to part_attachments_legacy_part_id_idx;
    alter index if exists public.part_attachments_storage_path_key
      rename to part_attachments_legacy_storage_path_key;
    comment on table public.part_attachments_legacy is
      'LEGACY files of the per-vehicle parts. Dropped by 20261128900000_drop_legacy_parts.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- c) suppliers.manage
-- -----------------------------------------------------------------------------
alter table public.role_capabilities drop constraint if exists role_capabilities_capability_check;
alter table public.role_capabilities add constraint role_capabilities_capability_check
  check (capability in (
    'data.read', 'fleets.manage',
    'vehicles.create', 'vehicles.edit', 'vehicles.delete',
    'files.upload', 'files.delete',
    'parts.create', 'parts.edit', 'parts.delete',
    'maintenances.create', 'maintenances.edit', 'maintenances.delete',
    'users.manage', 'demo.delete',
    'catalogs.manage', 'employees.manage',
    'suppliers.manage'
  ));

insert into public.role_capabilities (role, capability) values
  ('fleet_admin', 'suppliers.manage'),
  ('manager', 'suppliers.manage')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Helper used only while this migration runs (dropped at the end): RLS, grants
-- and one policy per operation with the given capabilities.
-- -----------------------------------------------------------------------------
create or replace function public.apply_capability_security(
  target regclass, insert_cap text, update_cap text, delete_cap text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t text := (select c.relname from pg_class c where c.oid = target);
begin
  execute format('alter table %s enable row level security', target);
  execute format('revoke all on table %s from public, anon, authenticated', target);
  execute format('grant select on table %s to authenticated', target);
  execute format('drop policy if exists %I on %s', t || '_select', target);
  execute format('drop policy if exists %I on %s', t || '_insert', target);
  execute format('drop policy if exists %I on %s', t || '_update', target);
  execute format('drop policy if exists %I on %s', t || '_delete', target);
  execute format(
    'create policy %I on %s for select to authenticated using ((select public.has_capability(%L)))',
    t || '_select', target, 'data.read');
  if insert_cap is not null then
    execute format('grant insert on table %s to authenticated', target);
    execute format(
      'create policy %I on %s for insert to authenticated with check ((select public.has_capability(%L)))',
      t || '_insert', target, insert_cap);
  end if;
  if update_cap is not null then
    execute format('grant update on table %s to authenticated', target);
    execute format(
      'create policy %I on %s for update to authenticated using ((select public.has_capability(%L))) with check ((select public.has_capability(%L)))',
      t || '_update', target, update_cap, update_cap);
  end if;
  if delete_cap is not null then
    execute format('grant delete on table %s to authenticated', target);
    execute format(
      'create policy %I on %s for delete to authenticated using ((select public.has_capability(%L)))',
      t || '_delete', target, delete_cap);
  end if;
end;
$$;
revoke all on function public.apply_capability_security(regclass, text, text, text)
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- d) Parts catalog.
-- -----------------------------------------------------------------------------
create table if not exists public.parts (
  id uuid primary key default gen_random_uuid(),
  internal_code text not null check (btrim(internal_code) <> '' and char_length(internal_code) <= 40),
  name text not null check (btrim(name) <> ''),
  description text,
  category_id uuid not null references public.part_categories (id) on delete restrict,
  unit_id uuid not null references public.units_of_measure (id) on delete restrict,
  min_stock numeric(12,2) not null default 0 check (min_stock >= 0),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.parts is
  'Parts catalog (phase B). internal_code is the business key of the inventory, never the supplier code.';
create unique index if not exists parts_internal_code_key on public.parts (internal_code);
create index if not exists parts_category_id_idx on public.parts (category_id);

-- internal_code in upper case with single spaces (same rule as vehicle codes).
create or replace function public.normalize_part_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.internal_code := public.normalize_code(new.internal_code);
  return new;
end;
$$;
revoke all on function public.normalize_part_code() from public, anon, authenticated;

drop trigger if exists parts_normalize_code on public.parts;
create trigger parts_normalize_code
  before insert or update of internal_code on public.parts
  for each row execute function public.normalize_part_code();
drop trigger if exists parts_set_updated_at on public.parts;
create trigger parts_set_updated_at
  before update on public.parts
  for each row execute function public.set_updated_at();

select public.apply_capability_security('public.parts', 'parts.create', 'parts.edit', 'parts.delete');

-- Files of a catalog part (photos, datasheets).
create table if not exists public.part_files (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.parts (id) on delete cascade,
  kind text not null check (kind in ('photo', 'datasheet', 'other')),
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists part_files_storage_path_key on public.part_files (storage_path);
create index if not exists part_files_part_id_idx on public.part_files (part_id);
drop trigger if exists part_files_set_updated_at on public.part_files;
create trigger part_files_set_updated_at
  before update on public.part_files
  for each row execute function public.set_updated_at();

select public.apply_capability_security('public.part_files', 'files.upload', 'files.upload', 'files.delete');
-- Once created, only the kind can change: a row can never be re-pointed to another object.
revoke update on table public.part_files from authenticated;
grant update (kind) on table public.part_files to authenticated;

create or replace function public.part_files_check_file()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_file_reference(new.storage_path, 'parts/' || new.part_id::text || '/');
  return new;
end;
$$;
revoke all on function public.part_files_check_file() from public, anon, authenticated;
drop trigger if exists part_files_check_file on public.part_files;
create trigger part_files_check_file
  before insert on public.part_files
  for each row execute function public.part_files_check_file();

-- Compatible vehicle models [Supuesto 2].
create table if not exists public.part_compatibility (
  part_id uuid not null references public.parts (id) on delete cascade,
  vehicle_model_id uuid not null references public.vehicle_models (id) on delete cascade,
  year_from int check (year_from between 1950 and 2100),
  year_to int check (year_to between 1950 and 2100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (part_id, vehicle_model_id),
  constraint part_compatibility_years check (year_to is null or year_from is null or year_to >= year_from)
);
create index if not exists part_compatibility_vehicle_model_id_idx
  on public.part_compatibility (vehicle_model_id);
drop trigger if exists part_compatibility_set_updated_at on public.part_compatibility;
create trigger part_compatibility_set_updated_at
  before update on public.part_compatibility
  for each row execute function public.set_updated_at();
select public.apply_capability_security(
  'public.part_compatibility', 'parts.create', 'parts.edit', 'parts.delete');

-- -----------------------------------------------------------------------------
-- d) Suppliers, branches, salespeople, parts by supplier.
-- -----------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  tax_id text,
  phone text,
  email text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists suppliers_name_key on public.suppliers (lower(name));
drop trigger if exists suppliers_set_updated_at on public.suppliers;
create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();
select public.apply_capability_security(
  'public.suppliers', 'suppliers.manage', 'suppliers.manage', 'suppliers.manage');

create table if not exists public.supplier_branches (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists supplier_branches_name_key
  on public.supplier_branches (supplier_id, lower(name));
drop trigger if exists supplier_branches_set_updated_at on public.supplier_branches;
create trigger supplier_branches_set_updated_at
  before update on public.supplier_branches
  for each row execute function public.set_updated_at();
select public.apply_capability_security(
  'public.supplier_branches', 'suppliers.manage', 'suppliers.manage', 'suppliers.manage');

create table if not exists public.salespeople (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (btrim(full_name) <> ''),
  phone text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists salespeople_set_updated_at on public.salespeople;
create trigger salespeople_set_updated_at
  before update on public.salespeople
  for each row execute function public.set_updated_at();
select public.apply_capability_security(
  'public.salespeople', 'suppliers.manage', 'suppliers.manage', 'suppliers.manage');

-- Where each salesperson works and since when [Supuesto 7]. Only move_salesperson writes.
create table if not exists public.salesperson_assignments (
  id uuid primary key default gen_random_uuid(),
  salesperson_id uuid not null references public.salespeople (id) on delete cascade,
  branch_id uuid not null references public.supplier_branches (id) on delete restrict,
  assigned_from date not null,
  assigned_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint salesperson_assignments_dates check (assigned_to is null or assigned_to >= assigned_from),
  -- Never two branches at the same time for one salesperson.
  constraint salesperson_assignments_no_overlap exclude using gist (
    salesperson_id with =,
    daterange(assigned_from, coalesce(assigned_to, 'infinity'::date), '[]') with &&
  )
);
create index if not exists salesperson_assignments_branch_id_idx
  on public.salesperson_assignments (branch_id);
drop trigger if exists salesperson_assignments_set_updated_at on public.salesperson_assignments;
create trigger salesperson_assignments_set_updated_at
  before update on public.salesperson_assignments
  for each row execute function public.set_updated_at();
select public.apply_capability_security('public.salesperson_assignments', null, null, null);

create table if not exists public.supplier_parts (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  part_id uuid not null references public.parts (id) on delete cascade,
  supplier_part_code text,
  list_price numeric(12,2) check (list_price >= 0),
  list_price_on date,
  lead_time_days int check (lead_time_days >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (supplier_id, part_id)
);
create index if not exists supplier_parts_part_id_idx on public.supplier_parts (part_id);
drop trigger if exists supplier_parts_set_updated_at on public.supplier_parts;
create trigger supplier_parts_set_updated_at
  before update on public.supplier_parts
  for each row execute function public.set_updated_at();
select public.apply_capability_security(
  'public.supplier_parts', 'suppliers.manage', 'suppliers.manage', 'suppliers.manage');

drop function public.apply_capability_security(regclass, text, text, text);

-- Current branch of each salesperson.
create or replace view public.salesperson_current_branch
with (security_invoker = true)
as
select a.salesperson_id, a.branch_id, a.assigned_from
from public.salesperson_assignments a
where a.assigned_to is null;
revoke all on table public.salesperson_current_branch from public, anon, authenticated;
grant select on table public.salesperson_current_branch to authenticated;

-- -----------------------------------------------------------------------------
-- Process 8: move_salesperson. Closes the current assignment the day before and
-- opens the new one, in one transaction. Also creates the first assignment of a
-- new salesperson (no current one).
-- -----------------------------------------------------------------------------
create or replace function public.move_salesperson(
  p_salesperson_id uuid,
  p_branch_id uuid,
  p_assigned_from date
)
returns public.salesperson_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.salesperson_assignments;
  created public.salesperson_assignments;
begin
  perform public.assert_capability('suppliers.manage');
  if p_assigned_from is null then
    raise exception 'invalid_date';
  end if;
  -- Serialize moves of the same salesperson.
  perform 1 from public.salespeople s where s.id = p_salesperson_id and s.is_active for update;
  if not found then
    raise exception 'invalid_salesperson';
  end if;
  if not exists (
    select 1 from public.supplier_branches b
    join public.suppliers su on su.id = b.supplier_id
    where b.id = p_branch_id and b.is_active and su.is_active
  ) then
    raise exception 'invalid_branch';
  end if;

  select * into current_row from public.salesperson_assignments a
  where a.salesperson_id = p_salesperson_id and a.assigned_to is null;
  if found then
    if current_row.branch_id = p_branch_id then
      raise exception 'already_in_branch';
    end if;
    -- The new start must be after the current start (the previous one closes the day before).
    if p_assigned_from <= current_row.assigned_from then
      raise exception 'invalid_date';
    end if;
    update public.salesperson_assignments
    set assigned_to = p_assigned_from - 1
    where id = current_row.id;
  elsif exists (
    select 1 from public.salesperson_assignments a
    where a.salesperson_id = p_salesperson_id and a.assigned_to >= p_assigned_from
  ) then
    -- No current assignment, but the history reaches the new start.
    raise exception 'invalid_date';
  end if;

  insert into public.salesperson_assignments (salesperson_id, branch_id, assigned_from)
  values (p_salesperson_id, p_branch_id, p_assigned_from)
  returning * into created;
  return created;
end;
$$;
revoke all on function public.move_salesperson(uuid, uuid, date) from public, anon;
grant execute on function public.move_salesperson(uuid, uuid, date) to authenticated;

-- Deactivating a salesperson ends their current assignment today (process 8:
-- "dar de baja es is_active = false y terminar su asignación vigente").
create or replace function public.salespeople_end_assignment_on_deactivate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_active and not new.is_active then
    update public.salesperson_assignments a
    set assigned_to = greatest(public.sv_today(), a.assigned_from)
    where a.salesperson_id = new.id and a.assigned_to is null;
  end if;
  return new;
end;
$$;
revoke all on function public.salespeople_end_assignment_on_deactivate()
  from public, anon, authenticated;
drop trigger if exists salespeople_end_assignment_on_deactivate on public.salespeople;
create trigger salespeople_end_assignment_on_deactivate
  after update of is_active on public.salespeople
  for each row execute function public.salespeople_end_assignment_on_deactivate();

-- -----------------------------------------------------------------------------
-- b) Functions that named the old tables.
-- -----------------------------------------------------------------------------

-- Legacy attachments are checked against their legacy part.
create or replace function public.part_attachments_check_file()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  owner_vehicle uuid;
begin
  select vehicle_id into owner_vehicle from public.parts_legacy where id = new.part_id;
  perform private.assert_file_reference(
    new.storage_path, owner_vehicle::text || '/parts/' || new.part_id::text || '/');
  return new;
end;
$$;

-- Deletion queue: photos, legacy attachments and catalog part files.
create or replace function public.queue_storage_deletion_from_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name in ('vehicle_photos', 'part_attachments', 'part_attachments_legacy', 'part_files') then
    insert into public.storage_deletions (storage_path) values (old.storage_path);
  end if;
  return old;
end;
$$;
revoke all on function public.queue_storage_deletion_from_row() from public, anon, authenticated;

drop trigger if exists part_files_queue_file_deletion on public.part_files;
create trigger part_files_queue_file_deletion
  after delete on public.part_files
  for each row execute function public.queue_storage_deletion_from_row();

-- Storage paths: vehicle folders (legacy part folders use parts_legacy) and the
-- catalog folder parts/{part_id}/{name}.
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
  if array_length(parts, 1) is null then
    return false;
  end if;
  if parts[1] = 'parts' then
    return array_length(parts, 1) = 3
      and parts[2] ~ uuid_pattern
      and coalesce(parts[3], '') <> ''
      and exists (select 1 from public.parts p where p.id = parts[2]::uuid);
  end if;
  if parts[1] !~ uuid_pattern then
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
        select 1 from public.parts_legacy p
        where p.id = parts[3]::uuid and p.vehicle_id = parts[1]::uuid
      );
  end if;
  return false;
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
    or exists (select 1 from public.part_attachments_legacy pa where pa.storage_path = p_path)
    or exists (select 1 from public.part_files pf where pf.storage_path = p_path)
  );
$$;
