-- =============================================================================
-- Phase E (docs/spec, migration 9): maintenance types linked to maintenances and
-- their suggested parts. Process 2.
--
-- * maintenances.maintenance_type_id (null: maintenances without type work as before);
--   complete_maintenance copies it to the next occurrence.
-- * maintenance_type_parts: suggested parts of each type (catalogs.manage writes).
-- * private.buy_shortages: the draft purchases of the shortages of a work order,
--   one per supplier (same rules as approve_diagnosis, decision 177). Internal:
--   only the definer functions call it.
-- * create_work_order_for_maintenance(p_maintenance_id, p_mechanic_id): the work
--   order of a scheduled maintenance with its suggested parts and the purchase of
--   shortages, all or nothing (workorders.create).
--
-- Safe to run more than once.
-- =============================================================================

alter table public.maintenances
  add column if not exists maintenance_type_id uuid
    references public.maintenance_types (id) on delete restrict;
create index if not exists maintenances_maintenance_type_id_idx
  on public.maintenances (maintenance_type_id);

-- complete_maintenance, unchanged except that the next occurrence keeps the type.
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
      (vehicle_id, series_id, maintenance_type_id, title, description, status, scheduled_on,
       recurrence_unit, recurrence_every)
    values
      (m.vehicle_id, m.series_id, m.maintenance_type_id, m.title, m.description, 'scheduled',
       p_next_scheduled_on, m.recurrence_unit, m.recurrence_every)
    returning id into next_id;
  end if;

  odometer := private.bump_vehicle_odometer(m.vehicle_id, p_mileage_km);

  return jsonb_build_object('maintenance_id', m.id, 'next_id', next_id, 'odometer', odometer);
end;
$$;

-- -----------------------------------------------------------------------------
-- maintenance_type_parts
-- -----------------------------------------------------------------------------
create table if not exists public.maintenance_type_parts (
  maintenance_type_id uuid not null references public.maintenance_types (id) on delete cascade,
  part_id uuid not null references public.parts (id) on delete cascade,
  quantity numeric(12,2) not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (maintenance_type_id, part_id)
);
comment on table public.maintenance_type_parts is
  'Suggested parts of a maintenance type (process 2); copied to the work order of a maintenance.';
create index if not exists maintenance_type_parts_part_id_idx
  on public.maintenance_type_parts (part_id);
drop trigger if exists maintenance_type_parts_set_updated_at on public.maintenance_type_parts;
create trigger maintenance_type_parts_set_updated_at
  before update on public.maintenance_type_parts
  for each row execute function public.set_updated_at();

alter table public.maintenance_type_parts enable row level security;
revoke all on table public.maintenance_type_parts from public, anon, authenticated;
grant select, insert, update, delete on table public.maintenance_type_parts to authenticated;
drop policy if exists maintenance_type_parts_select on public.maintenance_type_parts;
drop policy if exists maintenance_type_parts_insert on public.maintenance_type_parts;
drop policy if exists maintenance_type_parts_update on public.maintenance_type_parts;
drop policy if exists maintenance_type_parts_delete on public.maintenance_type_parts;
create policy maintenance_type_parts_select on public.maintenance_type_parts
  for select to authenticated using ((select public.has_capability('data.read')));
create policy maintenance_type_parts_insert on public.maintenance_type_parts
  for insert to authenticated with check ((select public.has_capability('catalogs.manage')));
create policy maintenance_type_parts_update on public.maintenance_type_parts
  for update to authenticated
  using ((select public.has_capability('catalogs.manage')))
  with check ((select public.has_capability('catalogs.manage')));
create policy maintenance_type_parts_delete on public.maintenance_type_parts
  for delete to authenticated using ((select public.has_capability('catalogs.manage')));

-- -----------------------------------------------------------------------------
-- private.buy_shortages: shortages of a work order against the stock, bought as one
-- draft purchase per supplier (the active supplier with the lowest list price).
-- Returns {purchase_order_ids, shortages, shortages_without_supplier}.
-- -----------------------------------------------------------------------------
create or replace function private.buy_shortages(
  p_work_order_id uuid,
  p_mechanic_id uuid,
  p_diagnosis_id uuid,
  p_maintenance_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.work_orders;
  buyer uuid;
  po_id uuid;
  po_ids uuid[] := '{}';
  sup record;
  shortages jsonb;
  without_supplier jsonb;
begin
  select * into w from public.work_orders where id = p_work_order_id;
  create temporary table if not exists pg_temp.order_shortages (
    part_id uuid primary key,
    missing numeric(12,2) not null,
    supplier_id uuid,
    unit_price numeric(12,2) not null
  ) on commit drop;
  truncate pg_temp.order_shortages;
  insert into pg_temp.order_shortages (part_id, missing, supplier_id, unit_price)
  select i.part_id, i.quantity - coalesce(s.stock, 0), best.supplier_id,
         coalesce(lp.unit_price, best.list_price, 0)
  from public.work_order_items i
  left join public.inventory_stock s on s.part_id = i.part_id
  left join public.part_last_purchase_price lp on lp.part_id = i.part_id
  left join lateral (
    select sp.supplier_id, sp.list_price
    from public.supplier_parts sp
    join public.suppliers su on su.id = sp.supplier_id and su.is_active
    where sp.part_id = i.part_id
    order by sp.list_price nulls last, su.name, su.id
    limit 1
  ) best on true
  where i.work_order_id = p_work_order_id and i.quantity - coalesce(s.stock, 0) > 0;

  select coalesce(jsonb_agg(jsonb_build_object('part_id', part_id, 'missing', missing)
                            order by part_id), '[]'::jsonb)
  into shortages from pg_temp.order_shortages;
  select coalesce(jsonb_agg(jsonb_build_object('part_id', part_id, 'missing', missing)
                            order by part_id), '[]'::jsonb)
  into without_supplier from pg_temp.order_shortages where supplier_id is null;

  if exists (select 1 from pg_temp.order_shortages where supplier_id is not null) then
    -- Buyer (decision 179): linked employee, else the oldest active buyer, else the mechanic.
    select coalesce(
      (select e.id from public.employees e where e.profile_id = auth.uid() and e.is_active),
      (select e.id from public.employees e join public.employee_roles r on r.id = e.role_id
        where e.is_active and r.code = 'buyer' order by e.created_at, e.id limit 1),
      p_mechanic_id)
    into buyer;
    for sup in
      select distinct a.supplier_id from pg_temp.order_shortages a
      where a.supplier_id is not null order by a.supplier_id
    loop
      insert into public.purchase_orders
        (supplier_id, buyer_id, vehicle_id, diagnosis_id, maintenance_id, notes, created_by)
      values (sup.supplier_id, buyer, w.vehicle_id, p_diagnosis_id, p_maintenance_id,
              'Comprador asignado automáticamente: revisar y reasignar', auth.uid())
      returning id into po_id;
      insert into public.purchase_order_items (purchase_order_id, part_id, quantity, unit_price)
      select po_id, a.part_id, a.missing, a.unit_price
      from pg_temp.order_shortages a where a.supplier_id = sup.supplier_id;
      po_ids := po_ids || po_id;
    end loop;
  end if;

  return jsonb_build_object(
    'purchase_order_ids', to_jsonb(po_ids),
    'shortages', shortages,
    'shortages_without_supplier', without_supplier
  );
end;
$$;
revoke all on function private.buy_shortages(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- create_work_order_for_maintenance (process 2).
-- -----------------------------------------------------------------------------
create or replace function public.create_work_order_for_maintenance(
  p_maintenance_id uuid,
  p_mechanic_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.maintenances;
  v_status text;
  wo_id uuid;
  bought jsonb;
begin
  perform public.assert_capability('workorders.create');
  select * into m from public.maintenances where id = p_maintenance_id for update;
  if not found or m.status <> 'scheduled' then
    raise exception 'maintenance_not_scheduled' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.work_orders w
    where w.maintenance_id = m.id and w.status in ('open', 'in_progress')
  ) then
    raise exception 'maintenance_already_has_order' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.employees e
    join public.employee_roles r on r.id = e.role_id
    where e.id = p_mechanic_id and e.is_active and r.code = 'mechanic'
  ) then
    raise exception 'invalid_mechanic' using errcode = 'P0001';
  end if;
  select status into v_status from public.vehicles where id = m.vehicle_id;
  if v_status = 'out_of_service' then
    raise exception 'vehicle_out_of_service' using errcode = 'P0001';
  end if;

  insert into public.work_orders (vehicle_id, mechanic_id, maintenance_id, description, created_by)
  values (m.vehicle_id, p_mechanic_id, m.id, m.title, auth.uid())
  returning id into wo_id;

  -- Suggested parts of the type, at the last received purchase price (or 0).
  insert into public.work_order_items (work_order_id, part_id, quantity, unit_cost)
  select wo_id, tp.part_id, tp.quantity, coalesce(lp.unit_price, 0)
  from public.maintenance_type_parts tp
  join public.parts p on p.id = tp.part_id and p.is_active
  left join public.part_last_purchase_price lp on lp.part_id = tp.part_id
  where tp.maintenance_type_id = m.maintenance_type_id;

  bought := private.buy_shortages(wo_id, p_mechanic_id, null, m.id);

  return jsonb_build_object(
    'work_order_id', wo_id,
    'purchase_order_id', bought -> 'purchase_order_ids' ->> 0,
    'purchase_order_ids', bought -> 'purchase_order_ids',
    'shortages', bought -> 'shortages',
    'shortages_without_supplier', bought -> 'shortages_without_supplier'
  );
end;
$$;
revoke all on function public.create_work_order_for_maintenance(uuid, uuid) from public, anon;
grant execute on function public.create_work_order_for_maintenance(uuid, uuid) to authenticated;
