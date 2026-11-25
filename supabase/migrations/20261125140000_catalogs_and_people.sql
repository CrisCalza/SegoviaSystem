-- =============================================================================
-- Phase A, migration 1: catalogs and people (docs/spec/05-plan-de-migracion.md).
--
--   * btree_gist (used by the vehicle_drivers exclusion in the next migration).
--   * employee_roles (read-only catalog) and employees, with a hierarchy that can
--     never form a cycle and a link to an app account that only users.manage sets.
--   * vehicle_models, part_categories, units_of_measure and maintenance_types
--     (suggested parts come in phase E).
--   * Capabilities catalogs.manage and employees.manage (Admin and Jefatura).
--
-- Rules as in every migration: RLS on every table, explicit grants to
-- "authenticated" only, nothing for "anon", one policy per operation through
-- has_capability(), functions with a pinned search_path. Safe to run again:
-- every object is created with "if not exists" / "or replace" and every seed row
-- with "on conflict do nothing".
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- a) New capabilities (docs/spec/03-permisos.md). Mirrored in domain/permissions.ts.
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
    'catalogs.manage', 'employees.manage'
  ));

insert into public.role_capabilities (role, capability) values
  ('fleet_admin', 'catalogs.manage'),
  ('fleet_admin', 'employees.manage'),
  ('manager', 'catalogs.manage'),
  ('manager', 'employees.manage')
on conflict do nothing;

-- Helper used only while this migration runs (dropped at the end): RLS, grants and
-- one policy per operation (select = data.read, writes = the given capability).
create or replace function public.apply_catalog_security(target regclass, write_cap text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t text := (select c.relname from pg_class c where c.oid = target);
begin
  execute format('alter table %s enable row level security', target);
  execute format('revoke all on table %s from public, anon, authenticated', target);
  execute format('grant select, insert, update, delete on table %s to authenticated', target);
  execute format('drop policy if exists %I on %s', t || '_select', target);
  execute format('drop policy if exists %I on %s', t || '_insert', target);
  execute format('drop policy if exists %I on %s', t || '_update', target);
  execute format('drop policy if exists %I on %s', t || '_delete', target);
  execute format(
    'create policy %I on %s for select to authenticated using ((select public.has_capability(%L)))',
    t || '_select', target, 'data.read');
  execute format(
    'create policy %I on %s for insert to authenticated with check ((select public.has_capability(%L)))',
    t || '_insert', target, write_cap);
  execute format(
    'create policy %I on %s for update to authenticated using ((select public.has_capability(%L))) with check ((select public.has_capability(%L)))',
    t || '_update', target, write_cap, write_cap);
  execute format(
    'create policy %I on %s for delete to authenticated using ((select public.has_capability(%L)))',
    t || '_delete', target, write_cap);
end;
$$;
revoke all on function public.apply_catalog_security(regclass, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- b) employee_roles: fixed catalog, read-only through the API.
-- -----------------------------------------------------------------------------
create table if not exists public.employee_roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]{1,30}$'),
  name text not null check (btrim(name) <> '' and char_length(name) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.employee_roles is
  'Employee roles (buyer, mechanic, driver, administrator). Not app roles: see profiles.role.';

insert into public.employee_roles (code, name) values
  ('buyer', 'Comprador'),
  ('mechanic', 'Mecánico'),
  ('driver', 'Piloto'),
  ('administrator', 'Administrador')
on conflict (code) do nothing;

drop trigger if exists employee_roles_set_updated_at on public.employee_roles;
create trigger employee_roles_set_updated_at
  before update on public.employee_roles
  for each row execute function public.set_updated_at();

alter table public.employee_roles enable row level security;
revoke all on table public.employee_roles from public, anon, authenticated;
grant select on table public.employee_roles to authenticated;
drop policy if exists employee_roles_select on public.employee_roles;
create policy employee_roles_select on public.employee_roles
  for select to authenticated using ((select public.has_capability('data.read')));

-- -----------------------------------------------------------------------------
-- c) employees
-- -----------------------------------------------------------------------------
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (btrim(full_name) <> '' and char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 30),
  role_id uuid not null references public.employee_roles (id) on delete restrict,
  -- Deleting a supervisor leaves the subordinates without one (they are not documents).
  supervisor_id uuid references public.employees (id) on delete set null,
  -- Link to an app account; only users.manage changes it (employees_guard_profile).
  profile_id uuid unique references public.profiles (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employees_supervisor_not_self check (supervisor_id is null or supervisor_id <> id)
);
comment on table public.employees is
  'People who work for the business. Not app users, although they may be linked to one (profile_id).';

create index if not exists employees_role_id_idx on public.employees (role_id);
create index if not exists employees_supervisor_id_idx on public.employees (supervisor_id);

drop trigger if exists employees_set_updated_at on public.employees;
create trigger employees_set_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

-- The hierarchy never has a cycle: walking up from the new supervisor must not reach
-- this employee. An advisory lock serializes concurrent changes to the hierarchy.
create or replace function public.employees_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_found boolean;
begin
  if new.supervisor_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.supervisor_id is not distinct from old.supervisor_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('public.employees.hierarchy'));
  with recursive chain(id, depth) as (
    select new.supervisor_id, 1
    union all
    select e.supervisor_id, c.depth + 1
    from chain c
    join public.employees e on e.id = c.id
    where e.supervisor_id is not null and c.depth < 1000
  )
  select exists (select 1 from chain where id = new.id) into v_found;
  if v_found then
    raise exception 'supervisor_cycle' using detail = 'The supervisor reports, directly or not, to this employee.';
  end if;
  return new;
end;
$$;
revoke all on function public.employees_prevent_cycle() from public, anon, authenticated;

drop trigger if exists employees_prevent_cycle on public.employees;
create trigger employees_prevent_cycle
  before insert or update of supervisor_id on public.employees
  for each row execute function public.employees_prevent_cycle();

-- profile_id (the link to an app account) is set or changed only with users.manage.
-- Same verifiable technique as vehicles_guard_update: API requests run as
-- "authenticated" / "anon"; migrations and definer functions run as the owner.
create or replace function public.employees_guard_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if (tg_op = 'INSERT' and new.profile_id is not null)
     or (tg_op = 'UPDATE' and new.profile_id is distinct from old.profile_id) then
    perform public.assert_capability('users.manage');
  end if;
  return new;
end;
$$;
revoke all on function public.employees_guard_profile() from public, anon, authenticated;

drop trigger if exists employees_guard_profile on public.employees;
create trigger employees_guard_profile
  before insert or update on public.employees
  for each row execute function public.employees_guard_profile();

select public.apply_catalog_security('public.employees', 'employees.manage');

-- -----------------------------------------------------------------------------
-- d) Catalogs (catalogs.manage)
-- -----------------------------------------------------------------------------
create table if not exists public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand text not null check (btrim(brand) <> '' and char_length(brand) <= 40),
  model text not null check (btrim(model) <> '' and char_length(model) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.vehicle_models is 'Vehicle brand and model (vehicles reference it by model_id).';
create unique index if not exists vehicle_models_brand_model_key
  on public.vehicle_models (lower(brand), lower(model));

create table if not exists public.part_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(name) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.part_categories is 'Part categories (filters, oils, brakes, tires).';
create unique index if not exists part_categories_name_key on public.part_categories (lower(name));

create table if not exists public.units_of_measure (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (btrim(code) <> '' and char_length(code) <= 20),
  name text not null check (btrim(name) <> '' and char_length(name) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.units_of_measure is 'Units of measure (unit, liter, gallon, set).';

create table if not exists public.maintenance_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(name) <= 80),
  description text check (char_length(description) <= 500),
  frequency_months integer check (frequency_months between 1 and 24),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.maintenance_types is
  'Maintenance types (oil change, air filter). Suggested parts: phase E (maintenance_type_parts).';
create unique index if not exists maintenance_types_name_key on public.maintenance_types (lower(name));

drop trigger if exists vehicle_models_set_updated_at on public.vehicle_models;
create trigger vehicle_models_set_updated_at
  before update on public.vehicle_models
  for each row execute function public.set_updated_at();
drop trigger if exists part_categories_set_updated_at on public.part_categories;
create trigger part_categories_set_updated_at
  before update on public.part_categories
  for each row execute function public.set_updated_at();
drop trigger if exists units_of_measure_set_updated_at on public.units_of_measure;
create trigger units_of_measure_set_updated_at
  before update on public.units_of_measure
  for each row execute function public.set_updated_at();
drop trigger if exists maintenance_types_set_updated_at on public.maintenance_types;
create trigger maintenance_types_set_updated_at
  before update on public.maintenance_types
  for each row execute function public.set_updated_at();

select public.apply_catalog_security('public.vehicle_models', 'catalogs.manage');
select public.apply_catalog_security('public.part_categories', 'catalogs.manage');
select public.apply_catalog_security('public.units_of_measure', 'catalogs.manage');
select public.apply_catalog_security('public.maintenance_types', 'catalogs.manage');

drop function public.apply_catalog_security(regclass, text);
