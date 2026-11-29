-- =============================================================================
-- Phase E (docs/spec, migration 11): vehicle retention. Process 7.
--
-- * A vehicle with history (work orders, diagnoses or purchases) is never deleted:
--   the foreign keys to vehicles are restrict, and a trigger answers
--   vehicle_has_history so the screen can offer "Marcar como fuera de servicio".
--   purchase_orders.vehicle_id goes from set null to restrict (decision 169).
-- * An out-of-service vehicle is not used in a new work order (by hand; the
--   functions approve_diagnosis and create_work_order_for_maintenance check it).
-- * delete_demo_vehicles deletes only sample vehicles without history.
--
-- Safe to run more than once.
-- =============================================================================

alter table public.purchase_orders drop constraint if exists purchase_orders_vehicle_id_fkey;
alter table public.purchase_orders add constraint purchase_orders_vehicle_id_fkey
  foreign key (vehicle_id) references public.vehicles (id) on delete restrict;
create index if not exists purchase_orders_vehicle_id_idx on public.purchase_orders (vehicle_id);

-- True when the vehicle has documents that must be kept (process 7).
create or replace function private.vehicle_has_history(p_vehicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.work_orders w where w.vehicle_id = p_vehicle_id)
    or exists (select 1 from public.diagnoses d where d.vehicle_id = p_vehicle_id)
    or exists (select 1 from public.purchase_orders o where o.vehicle_id = p_vehicle_id);
$$;
revoke all on function private.vehicle_has_history(uuid) from public, anon, authenticated;

create or replace function public.vehicles_keep_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.vehicle_has_history(old.id) then
    raise exception 'vehicle_has_history' using errcode = 'P0001', detail = old.id::text;
  end if;
  return old;
end;
$$;
revoke all on function public.vehicles_keep_history() from public, anon, authenticated;
drop trigger if exists vehicles_keep_history on public.vehicles;
create trigger vehicles_keep_history
  before delete on public.vehicles
  for each row execute function public.vehicles_keep_history();

-- work_orders_guard, plus: a new order by hand needs a vehicle in service.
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
    if exists (
      select 1 from public.vehicles v where v.id = new.vehicle_id and v.status = 'out_of_service'
    ) then
      raise exception 'vehicle_out_of_service' using errcode = 'P0001';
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

-- Sample vehicles: only those without history (the others stay; decision 186).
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
    delete from public.vehicles v
    where v.is_demo
      and not exists (select 1 from public.work_orders w where w.vehicle_id = v.id)
      and not exists (select 1 from public.diagnoses d where d.vehicle_id = v.id)
      and not exists (select 1 from public.purchase_orders o where o.vehicle_id = v.id)
    returning 1
  )
  select count(*) into deleted from removed;
  return deleted;
end;
$$;
