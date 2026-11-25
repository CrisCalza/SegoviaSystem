-- =============================================================================
-- Phase A, migration 2: vehicle models on vehicles, and driver assignments
-- (docs/spec/05-plan-de-migracion.md; process 6 in docs/spec/02-procesos/).
--
--   * vehicles.model_id replaces brand and model: the distinct pairs become
--     vehicle_models rows, every vehicle is linked, and both columns are dropped.
--   * vehicle_drivers: who drives each vehicle and since when. One driver at a
--     time per vehicle, enforced by an exclusion constraint (btree_gist); the
--     employee must have the driver role. No direct writes through the API: only
--     assign_vehicle_driver and end_vehicle_driver change it.
--   * View vehicle_current_driver (the assignment without assigned_to).
--
-- Audit of assignments and fleet moves: phase E (audit_log), see docs/decisions.md.
-- Safe to run again (guards on every step).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- a) vehicles.model_id
-- -----------------------------------------------------------------------------
alter table public.vehicles
  add column if not exists model_id uuid references public.vehicle_models (id) on delete restrict;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'vehicles' and column_name = 'brand'
  ) then
    -- One model per distinct (brand, model), ignoring case and outer spaces.
    insert into public.vehicle_models (brand, model)
    select distinct on (lower(btrim(brand)), lower(btrim(model))) btrim(brand), btrim(model)
    from public.vehicles
    order by lower(btrim(brand)), lower(btrim(model)), btrim(brand), btrim(model)
    on conflict do nothing;

    update public.vehicles v
    set model_id = m.id
    from public.vehicle_models m
    where v.model_id is null
      and lower(m.brand) = lower(btrim(v.brand))
      and lower(m.model) = lower(btrim(v.model));
  end if;
end;
$$;

alter table public.vehicles alter column model_id set not null;
alter table public.vehicles drop column if exists brand;
alter table public.vehicles drop column if exists model;

create index if not exists vehicles_fleet_id_model_id_idx on public.vehicles (fleet_id, model_id);
create index if not exists vehicles_model_id_idx on public.vehicles (model_id);
comment on column public.vehicles.model_id is 'Brand and model (vehicle_models). Replaces the old brand / model columns.';

-- -----------------------------------------------------------------------------
-- b) vehicle_drivers
-- -----------------------------------------------------------------------------
create table if not exists public.vehicle_drivers (
  id uuid primary key default gen_random_uuid(),
  -- CASCADE for now (deleting a vehicle removes its history, like its maintenances);
  -- phase E (vehicle_retention) turns references to vehicles into RESTRICT.
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete restrict,
  assigned_from date not null,
  assigned_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_drivers_dates check (assigned_to is null or assigned_to >= assigned_from),
  -- One driver at a time per vehicle: no two assignments of a vehicle overlap,
  -- whoever writes them (inclusive ranges; an open one runs to infinity).
  constraint vehicle_drivers_no_overlap exclude using gist (
    vehicle_id with =,
    daterange(assigned_from, assigned_to, '[]') with &&
  )
);
comment on table public.vehicle_drivers is
  'Driver assignments. Current driver = the row without assigned_to. Written only by assign_vehicle_driver / end_vehicle_driver.';

create index if not exists vehicle_drivers_vehicle_id_employee_id_idx
  on public.vehicle_drivers (vehicle_id, employee_id);
create index if not exists vehicle_drivers_employee_id_idx on public.vehicle_drivers (employee_id);

drop trigger if exists vehicle_drivers_set_updated_at on public.vehicle_drivers;
create trigger vehicle_drivers_set_updated_at
  before update on public.vehicle_drivers
  for each row execute function public.set_updated_at();

-- The employee must have the driver role (whoever writes the row).
create or replace function public.vehicle_drivers_check_driver()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.employees e
    join public.employee_roles r on r.id = e.role_id
    where e.id = new.employee_id and r.code = 'driver'
  ) then
    raise exception 'invalid_driver';
  end if;
  return new;
end;
$$;
revoke all on function public.vehicle_drivers_check_driver() from public, anon, authenticated;

drop trigger if exists vehicle_drivers_check_driver on public.vehicle_drivers;
create trigger vehicle_drivers_check_driver
  before insert or update of employee_id on public.vehicle_drivers
  for each row execute function public.vehicle_drivers_check_driver();

-- Read with data.read; no insert / update / delete for anyone through the API.
alter table public.vehicle_drivers enable row level security;
revoke all on table public.vehicle_drivers from public, anon, authenticated;
grant select on table public.vehicle_drivers to authenticated;
drop policy if exists vehicle_drivers_select on public.vehicle_drivers;
create policy vehicle_drivers_select on public.vehicle_drivers
  for select to authenticated using ((select public.has_capability('data.read')));

-- -----------------------------------------------------------------------------
-- c) vehicle_current_driver
-- -----------------------------------------------------------------------------
create or replace view public.vehicle_current_driver
with (security_invoker = true)
as
select vd.vehicle_id, vd.employee_id, vd.assigned_from
from public.vehicle_drivers vd
where vd.assigned_to is null;

revoke all on table public.vehicle_current_driver from public, anon, authenticated;
grant select on table public.vehicle_current_driver to authenticated;

-- -----------------------------------------------------------------------------
-- d) assign_vehicle_driver / end_vehicle_driver
--
-- Errors (message = code, the demo data layer throws the same codes):
--   not_authorized (42501), not_found (P0002), invalid_driver, vehicle_out_of_service,
--   invalid_date, already_assigned, no_active_assignment.
-- invalid_date: the start is null, after today in El Salvador, not after the start of
-- the vehicle's latest assignment, or (if that one is closed) not after its end.
-- -----------------------------------------------------------------------------
create or replace function public.assign_vehicle_driver(
  p_vehicle_id uuid, p_employee_id uuid, p_assigned_from date
)
returns public.vehicle_drivers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_last public.vehicle_drivers;
  v_new public.vehicle_drivers;
begin
  perform public.assert_capability('vehicles.edit');

  -- Locks the vehicle: concurrent assignments of the same vehicle run one after the other.
  select status into v_status from public.vehicles where id = p_vehicle_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002', detail = 'vehicle';
  end if;

  if not exists (
    select 1
    from public.employees e
    join public.employee_roles r on r.id = e.role_id
    where e.id = p_employee_id and e.is_active and r.code = 'driver'
  ) then
    raise exception 'invalid_driver';
  end if;

  if v_status = 'out_of_service' then
    raise exception 'vehicle_out_of_service';
  end if;

  select * into v_last
  from public.vehicle_drivers
  where vehicle_id = p_vehicle_id
  order by assigned_from desc
  limit 1;

  if p_assigned_from is null
     or p_assigned_from > public.sv_today()
     or (v_last.id is not null and p_assigned_from <= v_last.assigned_from)
     or (v_last.assigned_to is not null and p_assigned_from <= v_last.assigned_to) then
    raise exception 'invalid_date';
  end if;

  if v_last.id is not null and v_last.assigned_to is null and v_last.employee_id = p_employee_id then
    raise exception 'already_assigned';
  end if;

  if v_last.id is not null and v_last.assigned_to is null then
    update public.vehicle_drivers
    set assigned_to = p_assigned_from - 1
    where id = v_last.id;
  end if;

  insert into public.vehicle_drivers (vehicle_id, employee_id, assigned_from)
  values (p_vehicle_id, p_employee_id, p_assigned_from)
  returning * into v_new;
  return v_new;
end;
$$;
revoke all on function public.assign_vehicle_driver(uuid, uuid, date) from public, anon;
grant execute on function public.assign_vehicle_driver(uuid, uuid, date) to authenticated;
comment on function public.assign_vehicle_driver(uuid, uuid, date) is
  'Process 6: closes the current assignment (day before p_assigned_from) and opens the new one. Needs vehicles.edit.';

create or replace function public.end_vehicle_driver(p_vehicle_id uuid)
returns public.vehicle_drivers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.vehicle_drivers;
begin
  perform public.assert_capability('vehicles.edit');

  perform 1 from public.vehicles where id = p_vehicle_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002', detail = 'vehicle';
  end if;

  update public.vehicle_drivers
  set assigned_to = public.sv_today()
  where vehicle_id = p_vehicle_id and assigned_to is null
  returning * into v_row;
  if v_row.id is null then
    raise exception 'no_active_assignment';
  end if;
  return v_row;
end;
$$;
revoke all on function public.end_vehicle_driver(uuid) from public, anon;
grant execute on function public.end_vehicle_driver(uuid) to authenticated;
comment on function public.end_vehicle_driver(uuid) is
  'Process 6, "Terminar asignación": sets assigned_to = today (El Salvador) on the current assignment. Needs vehicles.edit.';
