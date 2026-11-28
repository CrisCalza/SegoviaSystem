-- =============================================================================
-- Phase D (docs/spec, migration 8): work order exits, views and the closing
-- functions. Processes 1 and 4.
--
-- inventory_movements gets the kind work (quantity_delta < 0, work_order_item_id;
-- one per work order item). The ledger stays append-only.
-- Views (security_invoker): work_order_totals, vehicle_part_history.
-- Functions (security definer, capability checked inside, one transaction):
--   approve_diagnosis(p_diagnosis_id, p_mechanic_id)
--   close_work_order(p_work_order_id, p_mileage_km, p_notes)
-- The audit records of the approval and the closing arrive with audit_log in
-- phase E (decision 176).
--
-- Safe to run more than once.
-- =============================================================================

alter table public.inventory_movements
  add column if not exists work_order_item_id uuid
    references public.work_order_items (id) on delete restrict;

alter table public.inventory_movements drop constraint if exists inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check
  check (kind in ('purchase', 'adjustment', 'work'));
alter table public.inventory_movements drop constraint if exists inventory_movements_kind_rules;
alter table public.inventory_movements add constraint inventory_movements_kind_rules check (
  (kind = 'purchase' and quantity_delta > 0 and purchase_order_item_id is not null
    and work_order_item_id is null and reason is null)
  or (kind = 'work' and quantity_delta < 0 and work_order_item_id is not null
    and purchase_order_item_id is null and reason is null)
  or (kind = 'adjustment' and purchase_order_item_id is null and work_order_item_id is null
    and char_length(btrim(coalesce(reason, ''))) >= 5)
);
-- One work movement per work order item.
create unique index if not exists inventory_movements_work_item_key
  on public.inventory_movements (work_order_item_id) where kind = 'work';

-- -----------------------------------------------------------------------------
-- Views.
-- -----------------------------------------------------------------------------
create or replace view public.work_order_totals
with (security_invoker = true)
as
select
  w.id as work_order_id,
  count(i.id)::integer as items_count,
  coalesce(sum(i.quantity * i.unit_cost), 0)::numeric(14,2) as total_cost
from public.work_orders w
left join public.work_order_items i on i.work_order_id = w.id
group by w.id;

-- The parts history of a vehicle: items of its closed work orders.
create or replace view public.vehicle_part_history
with (security_invoker = true)
as
select
  w.vehicle_id,
  i.part_id,
  w.id as work_order_id,
  w.number as work_order_number,
  i.quantity,
  i.unit_cost,
  w.closed_on
from public.work_orders w
join public.work_order_items i on i.work_order_id = w.id
where w.status = 'closed';

revoke all on table public.work_order_totals from public, anon, authenticated;
revoke all on table public.vehicle_part_history from public, anon, authenticated;
grant select on table public.work_order_totals to authenticated;
grant select on table public.vehicle_part_history to authenticated;

-- -----------------------------------------------------------------------------
-- approve_diagnosis: the work order, and a draft purchase per supplier with the
-- shortages, or nothing at all.
-- Buyer of the automatic purchases (decision 177): the active employee linked to
-- the approver, else the first active buyer, else the mechanic. It stays a draft
-- that a buyer reviews.
-- -----------------------------------------------------------------------------
create or replace function public.approve_diagnosis(p_diagnosis_id uuid, p_mechanic_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.diagnoses;
  v_status text;
  wo_id uuid;
  buyer uuid;
  po_id uuid;
  po_ids uuid[] := '{}';
  sup record;
  shortages jsonb;
  without_supplier jsonb;
begin
  perform public.assert_capability('diagnoses.approve');
  select * into d from public.diagnoses where id = p_diagnosis_id for update;
  if not found or d.status <> 'open' then
    raise exception 'diagnosis_not_open' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.diagnosis_items i where i.diagnosis_id = d.id) then
    raise exception 'diagnosis_without_items' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.employees e
    join public.employee_roles r on r.id = e.role_id
    where e.id = p_mechanic_id and e.is_active and r.code = 'mechanic'
  ) then
    raise exception 'invalid_mechanic' using errcode = 'P0001';
  end if;
  select status into v_status from public.vehicles where id = d.vehicle_id;
  if v_status = 'out_of_service' then
    raise exception 'vehicle_out_of_service' using errcode = 'P0001';
  end if;

  insert into public.work_orders (vehicle_id, mechanic_id, diagnosis_id, description, created_by)
  values (d.vehicle_id, p_mechanic_id, d.id, d.findings, auth.uid())
  returning id into wo_id;

  insert into public.work_order_items (work_order_id, part_id, quantity, unit_cost)
  select wo_id, i.part_id, i.quantity, coalesce(lp.unit_price, 0)
  from public.diagnosis_items i
  left join public.part_last_purchase_price lp on lp.part_id = i.part_id
  where i.diagnosis_id = d.id;

  -- Shortages and, per part, the active supplier with the lowest list price.
  create temporary table if not exists pg_temp.approve_shortages (
    part_id uuid primary key,
    missing numeric(12,2) not null,
    supplier_id uuid,
    unit_price numeric(12,2) not null
  ) on commit drop;
  truncate pg_temp.approve_shortages;
  insert into pg_temp.approve_shortages (part_id, missing, supplier_id, unit_price)
  select i.part_id, i.quantity - coalesce(s.stock, 0), best.supplier_id,
         coalesce(lp.unit_price, best.list_price, 0)
  from public.diagnosis_items i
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
  where i.diagnosis_id = d.id and i.quantity - coalesce(s.stock, 0) > 0;

  select coalesce(jsonb_agg(jsonb_build_object('part_id', part_id, 'missing', missing)
                            order by part_id), '[]'::jsonb)
  into shortages from pg_temp.approve_shortages;
  select coalesce(jsonb_agg(jsonb_build_object('part_id', part_id, 'missing', missing)
                            order by part_id), '[]'::jsonb)
  into without_supplier from pg_temp.approve_shortages where supplier_id is null;

  if exists (select 1 from pg_temp.approve_shortages where supplier_id is not null) then
    select coalesce(
      (select e.id from public.employees e where e.profile_id = auth.uid() and e.is_active),
      (select e.id from public.employees e join public.employee_roles r on r.id = e.role_id
        where e.is_active and r.code = 'buyer' order by e.full_name, e.id limit 1),
      p_mechanic_id)
    into buyer;
    for sup in
      select distinct a.supplier_id from pg_temp.approve_shortages a
      where a.supplier_id is not null order by a.supplier_id
    loop
      insert into public.purchase_orders (supplier_id, buyer_id, vehicle_id, diagnosis_id, created_by)
      values (sup.supplier_id, buyer, d.vehicle_id, d.id, auth.uid())
      returning id into po_id;
      insert into public.purchase_order_items (purchase_order_id, part_id, quantity, unit_price)
      select po_id, a.part_id, a.missing, a.unit_price
      from pg_temp.approve_shortages a where a.supplier_id = sup.supplier_id;
      po_ids := po_ids || po_id;
    end loop;
  end if;

  update public.diagnoses set status = 'approved' where id = d.id;

  return jsonb_build_object(
    'work_order_id', wo_id,
    'purchase_order_id', po_ids[1],
    'purchase_order_ids', to_jsonb(po_ids),
    'shortages', shortages,
    'shortages_without_supplier', without_supplier
  );
end;
$$;
revoke all on function public.approve_diagnosis(uuid, uuid) from public, anon;
grant execute on function public.approve_diagnosis(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- close_work_order: the exits, the odometer and the origin, or nothing at all.
-- -----------------------------------------------------------------------------
create or replace function public.close_work_order(
  p_work_order_id uuid,
  p_mileage_km integer,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.work_orders;
  vehicle_km integer;
  missing jsonb;
  created integer;
  total numeric;
  m public.maintenances;
  maintenance_result jsonb;
  part uuid;
begin
  perform public.assert_capability('workorders.close');
  select * into w from public.work_orders where id = p_work_order_id for update;
  if not found or w.status not in ('open', 'in_progress') then
    raise exception 'order_not_open' using errcode = 'P0001';
  end if;
  select mileage_km into vehicle_km from public.vehicles where id = w.vehicle_id for update;
  if p_mileage_km is null or p_mileage_km < 0 or p_mileage_km < vehicle_km then
    raise exception 'invalid_mileage' using errcode = 'P0001', detail = vehicle_km::text;
  end if;

  -- Serialize the movements of each part (same lock as adjust_inventory), in order.
  for part in
    select distinct i.part_id from public.work_order_items i
    where i.work_order_id = w.id order by i.part_id
  loop
    perform pg_advisory_xact_lock(hashtext('inventory:' || part::text));
  end loop;

  select jsonb_agg(jsonb_build_object('part_id', x.part_id, 'missing', x.missing) order by x.part_id)
  into missing
  from (
    select i.part_id, i.quantity - coalesce(sum(mv.quantity_delta), 0) as missing
    from public.work_order_items i
    left join public.inventory_movements mv on mv.part_id = i.part_id
    where i.work_order_id = w.id
    group by i.id, i.part_id, i.quantity
    having i.quantity > coalesce(sum(mv.quantity_delta), 0)
  ) x;
  if missing is not null then
    raise exception 'insufficient_stock' using errcode = 'P0001', detail = missing::text;
  end if;

  insert into public.inventory_movements (part_id, quantity_delta, kind, work_order_item_id, created_by)
  select i.part_id, -i.quantity, 'work', i.id, auth.uid()
  from public.work_order_items i where i.work_order_id = w.id;
  get diagnostics created = row_count;

  update public.work_orders
  set status = 'closed',
      closed_on = public.sv_today(),
      mileage_km = p_mileage_km,
      notes = coalesce(nullif(btrim(p_notes), ''), notes)
  where id = w.id;

  if p_mileage_km > vehicle_km then
    update public.vehicles set mileage_km = p_mileage_km where id = w.vehicle_id;
  end if;

  if w.diagnosis_id is not null then
    update public.diagnoses set status = 'closed' where id = w.diagnosis_id and status = 'approved';
  end if;

  if w.maintenance_id is not null then
    select * into m from public.maintenances where id = w.maintenance_id;
    if found and m.status = 'scheduled' then
      select total_cost into total from public.work_order_totals where work_order_id = w.id;
      maintenance_result := public.complete_maintenance(
        m.id, public.sv_today(), p_mileage_km, total, p_notes,
        case when m.recurrence_unit = 'months'
          then (public.sv_today() + make_interval(months => m.recurrence_every))::date
        end
      );
    end if;
  end if;

  return jsonb_build_object(
    'work_order_id', w.id,
    'movements', created,
    'maintenance', maintenance_result
  );
end;
$$;
revoke all on function public.close_work_order(uuid, integer, text) from public, anon;
grant execute on function public.close_work_order(uuid, integer, text) to authenticated;
