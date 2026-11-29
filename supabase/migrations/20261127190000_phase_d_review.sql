-- =============================================================================
-- Phase D review (decisions 175 and 177, as approved by the person):
--
-- * Rejecting a diagnosis: only open -> rejected, only with diagnoses.approve,
--   with a reason of at least 5 characters added to the notes. A rejected,
--   approved or closed diagnosis is never reopened nor edited (unchanged guard
--   rule, restated here).
-- * approve_diagnosis: the automatic buyer is chosen deterministically (date of
--   creation, then id) and the purchase notes say it must be reviewed. The
--   mechanic stays as the last resort.
--
-- The earlier phase D files are not edited (a migration on disk may be applied).
-- Safe to run more than once.
-- =============================================================================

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
    -- The reason is new text of at least 5 characters in the notes.
    if new.notes is not distinct from old.notes
       or char_length(btrim(coalesce(new.notes, '')))
          < char_length(btrim(coalesce(old.notes, ''))) + 5 then
      raise exception 'reject_reason_required' using errcode = 'P0001';
    end if;
    if (new.vehicle_id, new.reported_by, new.findings, new.diagnosed_on, new.mileage_km)
       is distinct from (old.vehicle_id, old.reported_by, old.findings, old.diagnosed_on, old.mileage_km) then
      raise exception 'diagnosis_not_editable' using errcode = 'P0001';
    end if;
    return new;
  end if;
  raise exception 'use_function' using errcode = 'P0001',
    detail = case when new.status = 'approved' then 'approve_diagnosis' else 'close_work_order' end;
end;
$$;
revoke all on function public.diagnoses_guard() from public, anon, authenticated;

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
    -- Buyer (decision 177): the active employee linked to the approver, else the
    -- oldest active buyer (created_at, id), else the mechanic.
    select coalesce(
      (select e.id from public.employees e where e.profile_id = auth.uid() and e.is_active),
      (select e.id from public.employees e join public.employee_roles r on r.id = e.role_id
        where e.is_active and r.code = 'buyer' order by e.created_at, e.id limit 1),
      p_mechanic_id)
    into buyer;
    for sup in
      select distinct a.supplier_id from pg_temp.approve_shortages a
      where a.supplier_id is not null order by a.supplier_id
    loop
      insert into public.purchase_orders
        (supplier_id, buyer_id, vehicle_id, diagnosis_id, notes, created_by)
      values (sup.supplier_id, buyer, d.vehicle_id, d.id,
              'Comprador asignado automáticamente: revisar y reasignar', auth.uid())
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
