-- =============================================================================
-- Phase D (docs/spec, migration 7): work orders. Process 4.
--
-- work_orders (number from work_order_number_seq, shown as OT-000123) and
-- work_order_items. The mechanic is an active employee with the mechanic role.
--
-- States: open -> in_progress -> closed, and open or in_progress -> cancelled.
--   * Created by hand (workorders.create) without origin; with a diagnosis only
--     by approve_diagnosis, with a maintenance only by the phase E function.
--   * open -> in_progress: workorders.edit.
--   * -> closed: only close_work_order (migration 8).
--   * open or in_progress -> cancelled: workorders.cancel.
--   * A closed or cancelled order never changes; its items neither.
-- The guard trigger enforces it for API requests (current_user authenticated).
--
-- Safe to run more than once.
-- =============================================================================

create sequence if not exists public.work_order_number_seq;
revoke all on sequence public.work_order_number_seq from public, anon, authenticated;
grant usage on sequence public.work_order_number_seq to authenticated;

create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  number int not null default nextval('public.work_order_number_seq'),
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  mechanic_id uuid not null references public.employees (id) on delete restrict,
  diagnosis_id uuid references public.diagnoses (id) on delete restrict,
  maintenance_id uuid references public.maintenances (id) on delete restrict,
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'closed', 'cancelled')),
  opened_on date not null default public.sv_today(),
  closed_on date,
  mileage_km int check (mileage_km >= 0),
  description text,
  notes text,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_orders_single_origin check (diagnosis_id is null or maintenance_id is null),
  constraint work_orders_closed_needs_data check (
    status <> 'closed' or (closed_on is not null and mileage_km is not null)
  )
);
comment on table public.work_orders is
  'Work orders (process 4). Closed only by close_work_order; cost from view work_order_totals.';
alter sequence public.work_order_number_seq owned by public.work_orders.number;
create unique index if not exists work_orders_number_key on public.work_orders (number);
create index if not exists work_orders_vehicle_status_idx on public.work_orders (vehicle_id, status);
create index if not exists work_orders_mechanic_id_idx on public.work_orders (mechanic_id);
create index if not exists work_orders_diagnosis_id_idx on public.work_orders (diagnosis_id);
create index if not exists work_orders_maintenance_id_idx on public.work_orders (maintenance_id);

drop trigger if exists work_orders_set_updated_at on public.work_orders;
create trigger work_orders_set_updated_at
  before update on public.work_orders
  for each row execute function public.set_updated_at();

create or replace function public.work_orders_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.mechanic_id is distinct from old.mechanic_id)
     and not exists (
       -- The mechanic is an active employee with the mechanic role [Supuesto 3].
       select 1 from public.employees e
       join public.employee_roles r on r.id = e.role_id
       where e.id = new.mechanic_id and e.is_active and r.code = 'mechanic'
     ) then
    raise exception 'invalid_mechanic' using errcode = 'P0001';
  end if;

  -- Not an API request (migration, dashboard, or a definer function).
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'open' or new.closed_on is not null then
      raise exception 'use_function' using errcode = 'P0001', detail = 'work_orders.status';
    end if;
    if new.diagnosis_id is not null or new.maintenance_id is not null then
      raise exception 'use_function' using errcode = 'P0001', detail = 'work_orders.origin';
    end if;
    new.created_by := auth.uid();
    return new;
  end if;

  -- UPDATE
  if (new.number, new.created_by, new.vehicle_id, new.diagnosis_id, new.maintenance_id)
     is distinct from (old.number, old.created_by, old.vehicle_id, old.diagnosis_id, old.maintenance_id) then
    raise exception 'order_not_editable' using errcode = 'P0001';
  end if;
  if old.status in ('closed', 'cancelled') then
    raise exception 'order_not_editable' using errcode = 'P0001';
  end if;
  if new.status = 'closed' or new.closed_on is distinct from old.closed_on
     or new.mileage_km is distinct from old.mileage_km then
    raise exception 'use_function' using errcode = 'P0001', detail = 'close_work_order';
  end if;
  if new.status = old.status then
    return new;
  end if;
  if old.status = 'open' and new.status = 'in_progress' then
    perform public.assert_capability('workorders.edit');
    return new;
  end if;
  if new.status = 'cancelled' then
    perform public.assert_capability('workorders.cancel');
    return new;
  end if;
  raise exception 'invalid_status_change' using errcode = 'P0001',
    detail = old.status || ' -> ' || new.status;
end;
$$;
revoke all on function public.work_orders_guard() from public, anon, authenticated;
drop trigger if exists work_orders_guard on public.work_orders;
create trigger work_orders_guard
  before insert or update on public.work_orders
  for each row execute function public.work_orders_guard();

alter table public.work_orders enable row level security;
revoke all on table public.work_orders from public, anon, authenticated;
grant select, insert, update, delete on table public.work_orders to authenticated;
drop policy if exists work_orders_select on public.work_orders;
drop policy if exists work_orders_insert on public.work_orders;
drop policy if exists work_orders_update on public.work_orders;
drop policy if exists work_orders_delete on public.work_orders;
create policy work_orders_select on public.work_orders
  for select to authenticated using ((select public.has_capability('data.read')));
create policy work_orders_insert on public.work_orders
  for insert to authenticated
  with check ((select public.has_capability('workorders.create')) and status = 'open');
create policy work_orders_update on public.work_orders
  for update to authenticated
  using (
    status in ('open', 'in_progress')
    and ((select public.has_capability('workorders.edit'))
      or (select public.has_capability('workorders.cancel')))
  )
  with check (
    status in ('open', 'in_progress', 'cancelled')
    and ((select public.has_capability('workorders.edit'))
      or (select public.has_capability('workorders.cancel')))
  );
create policy work_orders_delete on public.work_orders
  for delete to authenticated
  using ((select public.has_capability('workorders.delete')) and status in ('open', 'cancelled'));

-- -----------------------------------------------------------------------------
-- work_order_items: edited while the order is open or in progress.
-- -----------------------------------------------------------------------------
create table if not exists public.work_order_items (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders (id) on delete cascade,
  part_id uuid not null references public.parts (id) on delete restrict,
  quantity numeric(12,2) not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists work_order_items_order_part_key
  on public.work_order_items (work_order_id, part_id);
create index if not exists work_order_items_part_id_idx on public.work_order_items (part_id);
drop trigger if exists work_order_items_set_updated_at on public.work_order_items;
create trigger work_order_items_set_updated_at
  before update on public.work_order_items
  for each row execute function public.set_updated_at();
drop trigger if exists work_order_items_active_part on public.work_order_items;
create trigger work_order_items_active_part
  before insert or update on public.work_order_items
  for each row execute function public.document_item_active_part();

-- Without a cost, the price of the last received purchase of the part, or 0 [Supuesto 6].
create or replace function public.work_order_items_default_cost()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.unit_cost is null then
    select coalesce((
      select i.unit_price
      from public.purchase_order_items i
      join public.purchase_orders o on o.id = i.purchase_order_id
      where i.part_id = new.part_id and o.status = 'received'
      order by o.received_on desc, o.number desc
      limit 1
    ), 0) into new.unit_cost;
  end if;
  return new;
end;
$$;
revoke all on function public.work_order_items_default_cost() from public, anon, authenticated;
drop trigger if exists work_order_items_default_cost on public.work_order_items;
create trigger work_order_items_default_cost
  before insert on public.work_order_items
  for each row execute function public.work_order_items_default_cost();

create or replace function private.work_order_is_editable(p_work_order_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.work_orders w
    where w.id = p_work_order_id and w.status in ('open', 'in_progress')
  );
$$;
revoke all on function private.work_order_is_editable(uuid) from public, anon;
grant execute on function private.work_order_is_editable(uuid) to authenticated;

alter table public.work_order_items enable row level security;
revoke all on table public.work_order_items from public, anon, authenticated;
grant select, insert, update, delete on table public.work_order_items to authenticated;
drop policy if exists work_order_items_select on public.work_order_items;
drop policy if exists work_order_items_insert on public.work_order_items;
drop policy if exists work_order_items_update on public.work_order_items;
drop policy if exists work_order_items_delete on public.work_order_items;
create policy work_order_items_select on public.work_order_items
  for select to authenticated using ((select public.has_capability('data.read')));
create policy work_order_items_insert on public.work_order_items
  for insert to authenticated
  with check (
    (select public.has_capability('workorders.edit')) and private.work_order_is_editable(work_order_id)
  );
create policy work_order_items_update on public.work_order_items
  for update to authenticated
  using ((select public.has_capability('workorders.edit')) and private.work_order_is_editable(work_order_id))
  with check (
    (select public.has_capability('workorders.edit')) and private.work_order_is_editable(work_order_id)
  );
create policy work_order_items_delete on public.work_order_items
  for delete to authenticated
  using ((select public.has_capability('workorders.edit')) and private.work_order_is_editable(work_order_id));
