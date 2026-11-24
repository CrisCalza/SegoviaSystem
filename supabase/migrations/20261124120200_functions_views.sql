-- =============================================================================
-- RPC functions and views.
--
-- Functions are SECURITY INVOKER: they run with the caller's privileges, so RLS
-- still applies. They also check is_fleet_admin() first and raise 42501
-- (insufficient_privilege) otherwise, so other roles get an explicit denial
-- instead of an empty result. EXECUTE is granted to "authenticated" only.
--
-- Views use security_invoker = true: they read the tables with the caller's
-- privileges and RLS. "Today" is sv_today() (America/El_Salvador).
-- =============================================================================

create function public.assert_fleet_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_fleet_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.assert_fleet_admin() from public, anon;
grant execute on function public.assert_fleet_admin() to authenticated;

-- -----------------------------------------------------------------------------
-- complete_maintenance: one transaction (decision 42).
--   1. Marks the scheduled maintenance as completed with the closing data.
--   2. If it repeats and p_next_scheduled_on is given, creates the next occurrence
--      (same series, title, description and recurrence; no notes). The caller
--      computes the date with the calendar-month rule (features/maintenances/dates.ts).
--   3. Raises the vehicle's odometer when p_mileage_km is higher than the current one.
-- Returns {"maintenance_id", "next_id" | null, "odometer": {"previous_km", "new_km"} | null}.
-- Errors: 42501 not_authorized, P0002 maintenance_not_found, P0001 maintenance_not_scheduled,
--         22023 completed_on_in_future / completed_on_required.
-- -----------------------------------------------------------------------------
create function public.complete_maintenance(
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
  previous_km integer;
  odometer jsonb;
begin
  perform public.assert_fleet_admin();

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
    insert into public.maintenances
      (vehicle_id, series_id, title, description, status, scheduled_on, recurrence_unit, recurrence_every)
    values
      (m.vehicle_id, m.series_id, m.title, m.description, 'scheduled', p_next_scheduled_on,
       m.recurrence_unit, m.recurrence_every)
    returning id into next_id;
  end if;

  if p_mileage_km is not null then
    select mileage_km into previous_km from public.vehicles where id = m.vehicle_id for update;
    if p_mileage_km > previous_km then
      update public.vehicles set mileage_km = p_mileage_km where id = m.vehicle_id;
      odometer := jsonb_build_object('previous_km', previous_km, 'new_km', p_mileage_km);
    end if;
  end if;

  return jsonb_build_object('maintenance_id', m.id, 'next_id', next_id, 'odometer', odometer);
end;
$$;
revoke all on function public.complete_maintenance(uuid, date, integer, numeric, text, date) from public, anon;
grant execute on function public.complete_maintenance(uuid, date, integer, numeric, text, date) to authenticated;

-- -----------------------------------------------------------------------------
-- Truck photos: changing the primary photo must not break the one-primary index.
-- -----------------------------------------------------------------------------
create function public.set_primary_vehicle_photo(p_photo_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_vehicle uuid;
begin
  perform public.assert_fleet_admin();
  select vehicle_id into target_vehicle from public.vehicle_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;
  perform 1 from public.vehicles where id = target_vehicle for update;
  update public.vehicle_photos set is_primary = false
  where vehicle_id = target_vehicle and is_primary and id <> p_photo_id;
  update public.vehicle_photos set is_primary = true where id = p_photo_id;
  return target_vehicle;
end;
$$;
revoke all on function public.set_primary_vehicle_photo(uuid) from public, anon;
grant execute on function public.set_primary_vehicle_photo(uuid) to authenticated;

-- Deletes a photo; if it was the primary one, the oldest remaining photo becomes primary.
-- The file goes to storage_deletions (trigger). Returns the deleted object path.
create function public.remove_vehicle_photo(p_photo_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  removed public.vehicle_photos;
begin
  perform public.assert_fleet_admin();
  select * into removed from public.vehicle_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;
  perform 1 from public.vehicles where id = removed.vehicle_id for update;
  delete from public.vehicle_photos where id = p_photo_id;
  if removed.is_primary then
    update public.vehicle_photos set is_primary = true
    where id = (
      select id from public.vehicle_photos
      where vehicle_id = removed.vehicle_id
      order by created_at, id
      limit 1
    );
  end if;
  return removed.storage_path;
end;
$$;
revoke all on function public.remove_vehicle_photo(uuid) from public, anon;
grant execute on function public.remove_vehicle_photo(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Sample vehicles (is_demo = true, loaded by seed.sql).
-- Deleting them cascades to their photos, parts, attachments and maintenances;
-- their files go to storage_deletions through the triggers. Fleets are not touched.
-- -----------------------------------------------------------------------------
create function public.delete_demo_vehicles()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform public.assert_fleet_admin();
  with removed as (
    delete from public.vehicles where is_demo returning 1
  )
  select count(*) into deleted from removed;
  return deleted;
end;
$$;
revoke all on function public.delete_demo_vehicles() from public, anon;
grant execute on function public.delete_demo_vehicles() to authenticated;

create function public.demo_vehicle_count()
returns integer
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  total integer;
begin
  perform public.assert_fleet_admin();
  select count(*) into total from public.vehicles where is_demo;
  return total;
end;
$$;
revoke all on function public.demo_vehicle_count() from public, anon;
grant execute on function public.demo_vehicle_count() to authenticated;

-- -----------------------------------------------------------------------------
-- Views (security_invoker): RLS of the underlying tables applies to the caller.
-- -----------------------------------------------------------------------------

-- Fleets with their real vehicle count (FleetRepository.listWithStats).
create view public.fleets_with_stats
with (security_invoker = true)
as
select
  f.id, f.name, f.owner_name, f.description, f.created_at, f.updated_at,
  count(v.id)::integer as vehicle_count
from public.fleets f
left join public.vehicles v on v.fleet_id = f.id
group by f.id;

-- The nearest scheduled maintenance per vehicle, with its state for today in El Salvador:
-- overdue (before today), due_soon (today to 15 days) or upcoming (later).
create view public.vehicle_next_maintenance
with (security_invoker = true)
as
select distinct on (m.vehicle_id)
  m.vehicle_id,
  v.fleet_id,
  m.id as maintenance_id,
  m.title,
  m.scheduled_on,
  (m.scheduled_on - public.sv_today()) as days_until,
  case
    when m.scheduled_on < public.sv_today() then 'overdue'
    when m.scheduled_on - public.sv_today() <= 15 then 'due_soon'
    else 'upcoming'
  end as state
from public.maintenances m
join public.vehicles v on v.id = m.vehicle_id
where m.status = 'scheduled'
order by m.vehicle_id, m.scheduled_on, m.created_at, m.id;

-- Per fleet: scheduled maintenances (not vehicles) overdue and due within 15 days (decision 45).
create view public.fleet_maintenance_alerts
with (security_invoker = true)
as
select
  f.id as fleet_id,
  count(m.id) filter (where m.scheduled_on < public.sv_today())::integer as overdue_count,
  count(m.id) filter (
    where m.scheduled_on >= public.sv_today() and m.scheduled_on <= public.sv_today() + 15
  )::integer as due_soon_count
from public.fleets f
left join public.vehicles v on v.fleet_id = f.id
left join public.maintenances m on m.vehicle_id = v.id and m.status = 'scheduled'
group by f.id;

revoke all on table public.fleets_with_stats from public, anon, authenticated;
revoke all on table public.vehicle_next_maintenance from public, anon, authenticated;
revoke all on table public.fleet_maintenance_alerts from public, anon, authenticated;
grant select on table public.fleets_with_stats to authenticated;
grant select on table public.vehicle_next_maintenance to authenticated;
grant select on table public.fleet_maintenance_alerts to authenticated;
