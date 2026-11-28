-- =============================================================================
-- Phase D (docs/spec, migration 6): corrective diagnoses. Process 1.
--
-- diagnoses and diagnosis_items; purchase_orders.diagnosis_id (never together
-- with maintenance_id).
--
-- States: open -> approved | rejected; approved -> closed.
--   * open is edited with diagnoses.edit (items too, only while open).
--   * open -> approved: only approve_diagnosis (migration 8).
--   * open -> rejected: diagnoses.approve and a reason in the notes (decision 175).
--   * approved -> closed: only close_work_order (migration 8).
-- The guard trigger enforces it for API requests (current_user authenticated);
-- the definer functions run as their owner (same technique as purchase_orders).
--
-- Capabilities (docs/spec/03-permisos.md): diagnoses.create, diagnoses.edit,
-- workorders.edit, workorders.close (Admin, Jefatura, Operario); diagnoses.approve,
-- diagnoses.delete, workorders.create, workorders.cancel, workorders.delete
-- (Admin, Jefatura). The workorders.* ones are used by migrations 7 and 8.
--
-- Safe to run more than once.
-- =============================================================================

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
    'suppliers.manage',
    'purchases.create', 'purchases.edit', 'purchases.receive',
    'purchases.cancel', 'purchases.delete',
    'inventory.adjust',
    'diagnoses.create', 'diagnoses.edit', 'diagnoses.approve', 'diagnoses.delete',
    'workorders.create', 'workorders.edit', 'workorders.close',
    'workorders.cancel', 'workorders.delete'
  ));

insert into public.role_capabilities (role, capability)
select r, c from (values
  ('fleet_admin', 'diagnoses.create'), ('fleet_admin', 'diagnoses.edit'),
  ('fleet_admin', 'diagnoses.approve'), ('fleet_admin', 'diagnoses.delete'),
  ('fleet_admin', 'workorders.create'), ('fleet_admin', 'workorders.edit'),
  ('fleet_admin', 'workorders.close'), ('fleet_admin', 'workorders.cancel'),
  ('fleet_admin', 'workorders.delete'),
  ('manager', 'diagnoses.create'), ('manager', 'diagnoses.edit'),
  ('manager', 'diagnoses.approve'), ('manager', 'diagnoses.delete'),
  ('manager', 'workorders.create'), ('manager', 'workorders.edit'),
  ('manager', 'workorders.close'), ('manager', 'workorders.cancel'),
  ('manager', 'workorders.delete'),
  ('operator', 'diagnoses.create'), ('operator', 'diagnoses.edit'),
  ('operator', 'workorders.edit'), ('operator', 'workorders.close')
) as v (r, c)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- diagnoses
-- -----------------------------------------------------------------------------
create table if not exists public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  reported_by uuid not null references public.employees (id) on delete restrict,
  diagnosed_on date not null default public.sv_today(),
  mileage_km int check (mileage_km >= 0),
  findings text not null check (btrim(findings) <> ''),
  status text not null default 'open'
    check (status in ('open', 'approved', 'rejected', 'closed')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.diagnoses is
  'Corrective diagnoses (process 1). Approved only by approve_diagnosis, closed only by close_work_order.';
create index if not exists diagnoses_vehicle_status_idx on public.diagnoses (vehicle_id, status);
create index if not exists diagnoses_reported_by_idx on public.diagnoses (reported_by);

drop trigger if exists diagnoses_set_updated_at on public.diagnoses;
create trigger diagnoses_set_updated_at
  before update on public.diagnoses
  for each row execute function public.set_updated_at();

create or replace function public.diagnoses_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Not an API request (migration, dashboard, or a definer function).
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'open' then
      raise exception 'use_function' using errcode = 'P0001', detail = 'diagnoses.status';
    end if;
    return new;
  end if;

  if old.status <> 'open' then
    raise exception 'diagnosis_not_editable' using errcode = 'P0001';
  end if;
  if new.status = old.status then
    return new;
  end if;
  if new.status = 'rejected' then
    perform public.assert_capability('diagnoses.approve');
    if nullif(btrim(new.notes), '') is null or new.notes is not distinct from old.notes then
      raise exception 'reject_reason_required' using errcode = 'P0001';
    end if;
    if (new.vehicle_id, new.reported_by, new.findings)
       is distinct from (old.vehicle_id, old.reported_by, old.findings) then
      raise exception 'diagnosis_not_editable' using errcode = 'P0001';
    end if;
    return new;
  end if;
  raise exception 'use_function' using errcode = 'P0001',
    detail = case when new.status = 'approved' then 'approve_diagnosis' else 'close_work_order' end;
end;
$$;
revoke all on function public.diagnoses_guard() from public, anon, authenticated;
drop trigger if exists diagnoses_guard on public.diagnoses;
create trigger diagnoses_guard
  before insert or update on public.diagnoses
  for each row execute function public.diagnoses_guard();

alter table public.diagnoses enable row level security;
revoke all on table public.diagnoses from public, anon, authenticated;
grant select, insert, update, delete on table public.diagnoses to authenticated;
drop policy if exists diagnoses_select on public.diagnoses;
drop policy if exists diagnoses_insert on public.diagnoses;
drop policy if exists diagnoses_update on public.diagnoses;
drop policy if exists diagnoses_delete on public.diagnoses;
create policy diagnoses_select on public.diagnoses
  for select to authenticated using ((select public.has_capability('data.read')));
create policy diagnoses_insert on public.diagnoses
  for insert to authenticated
  with check ((select public.has_capability('diagnoses.create')) and status = 'open');
-- Edit (open) needs diagnoses.edit; rejecting needs diagnoses.approve (guard).
create policy diagnoses_update on public.diagnoses
  for update to authenticated
  using (
    status = 'open'
    and ((select public.has_capability('diagnoses.edit'))
      or (select public.has_capability('diagnoses.approve')))
  )
  with check (
    status in ('open', 'rejected')
    and ((select public.has_capability('diagnoses.edit'))
      or (select public.has_capability('diagnoses.approve')))
  );
create policy diagnoses_delete on public.diagnoses
  for delete to authenticated
  using ((select public.has_capability('diagnoses.delete')) and status in ('open', 'rejected'));

-- -----------------------------------------------------------------------------
-- diagnosis_items: edited only while the diagnosis is open; only active parts.
-- -----------------------------------------------------------------------------
create table if not exists public.diagnosis_items (
  diagnosis_id uuid not null references public.diagnoses (id) on delete cascade,
  part_id uuid not null references public.parts (id) on delete restrict,
  quantity numeric(12,2) not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (diagnosis_id, part_id)
);
create index if not exists diagnosis_items_part_id_idx on public.diagnosis_items (part_id);
drop trigger if exists diagnosis_items_set_updated_at on public.diagnosis_items;
create trigger diagnosis_items_set_updated_at
  before update on public.diagnosis_items
  for each row execute function public.set_updated_at();

-- An item (diagnosis or work order) names an active part of the catalog.
create or replace function public.document_item_active_part()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.part_id is not distinct from old.part_id then
    return new;
  end if;
  if not exists (select 1 from public.parts p where p.id = new.part_id and p.is_active) then
    raise exception 'invalid_part' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.document_item_active_part() from public, anon, authenticated;
drop trigger if exists diagnosis_items_active_part on public.diagnosis_items;
create trigger diagnosis_items_active_part
  before insert or update on public.diagnosis_items
  for each row execute function public.document_item_active_part();

create or replace function private.diagnosis_is_open(p_diagnosis_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.diagnoses d where d.id = p_diagnosis_id and d.status = 'open'
  );
$$;
revoke all on function private.diagnosis_is_open(uuid) from public, anon;
grant execute on function private.diagnosis_is_open(uuid) to authenticated;

alter table public.diagnosis_items enable row level security;
revoke all on table public.diagnosis_items from public, anon, authenticated;
grant select, insert, update, delete on table public.diagnosis_items to authenticated;
drop policy if exists diagnosis_items_select on public.diagnosis_items;
drop policy if exists diagnosis_items_insert on public.diagnosis_items;
drop policy if exists diagnosis_items_update on public.diagnosis_items;
drop policy if exists diagnosis_items_delete on public.diagnosis_items;
create policy diagnosis_items_select on public.diagnosis_items
  for select to authenticated using ((select public.has_capability('data.read')));
create policy diagnosis_items_insert on public.diagnosis_items
  for insert to authenticated
  with check (
    (select public.has_capability('diagnoses.edit')) and private.diagnosis_is_open(diagnosis_id)
  );
create policy diagnosis_items_update on public.diagnosis_items
  for update to authenticated
  using ((select public.has_capability('diagnoses.edit')) and private.diagnosis_is_open(diagnosis_id))
  with check (
    (select public.has_capability('diagnoses.edit')) and private.diagnosis_is_open(diagnosis_id)
  );
create policy diagnosis_items_delete on public.diagnosis_items
  for delete to authenticated
  using ((select public.has_capability('diagnoses.edit')) and private.diagnosis_is_open(diagnosis_id));

-- -----------------------------------------------------------------------------
-- purchase_orders.diagnosis_id: the purchase of shortages of a diagnosis.
-- -----------------------------------------------------------------------------
alter table public.purchase_orders
  add column if not exists diagnosis_id uuid references public.diagnoses (id) on delete set null;
create index if not exists purchase_orders_diagnosis_id_idx on public.purchase_orders (diagnosis_id);
alter table public.purchase_orders drop constraint if exists purchase_orders_single_origin;
alter table public.purchase_orders add constraint purchase_orders_single_origin
  check (diagnosis_id is null or maintenance_id is null);
