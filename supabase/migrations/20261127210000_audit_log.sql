-- =============================================================================
-- Phase E (docs/spec, migration 10): audit log. Processes 6 and 7, and the state
-- changes of documents.
--
-- * audit_log: who changed what and when. Append-only like the inventory ledger:
--   nobody (no role, no policy) updates or deletes a row, and a trigger refuses it
--   even for the table owner. Read: audit.read (Admin; decision 184).
-- * private.audit_row(): one trigger function for every audited table. With
--   arguments (the watched columns), an update is recorded only when one of them
--   changed, and details keep just those columns before and after; without
--   arguments, any change but updated_at is recorded.
-- * Audited: vehicles (insert, delete; status, fleet, plate, code, model, VIN),
--   vehicle_drivers, employees, suppliers (every change), purchase_orders,
--   work_orders and diagnoses (insert, delete, status), inventory_movements
--   (every insert: the inventory functions).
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
    'workorders.cancel', 'workorders.delete',
    'audit.read'
  ));
insert into public.role_capabilities (role, capability)
values ('fleet_admin', 'audit.read')
on conflict do nothing;

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb
);
comment on table public.audit_log is
  'Audit log (append-only): filled by triggers; read with audit.read.';
create index if not exists audit_log_table_record_idx
  on public.audit_log (table_name, record_id, changed_at);
create index if not exists audit_log_changed_at_idx on public.audit_log (changed_at desc);

create or replace function public.audit_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'append_only' using errcode = 'P0001', detail = 'audit_log';
end;
$$;
revoke all on function public.audit_log_append_only() from public, anon, authenticated;
drop trigger if exists audit_log_append_only on public.audit_log;
create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function public.audit_log_append_only();
drop trigger if exists audit_log_no_truncate on public.audit_log;
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_append_only();

alter table public.audit_log enable row level security;
revoke all on table public.audit_log from public, anon, authenticated;
grant select on table public.audit_log to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'revoke update, delete, truncate on table public.audit_log from service_role';
  end if;
end;
$$;
drop policy if exists audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log
  for select to authenticated using ((select public.has_capability('audit.read')));

-- -----------------------------------------------------------------------------
-- The trigger function (security definer: it writes the log whoever changes the row).
-- -----------------------------------------------------------------------------
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  watched text[] := tg_argv;
  before_values jsonb := '{}'::jsonb;
  after_values jsonb := '{}'::jsonb;
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(new_row) loop
      continue when k in ('updated_at', 'created_at');
      continue when cardinality(watched) > 0 and not (k = any (watched));
      if new_row -> k is distinct from old_row -> k then
        before_values := before_values || jsonb_build_object(k, old_row -> k);
        after_values := after_values || jsonb_build_object(k, new_row -> k);
      end if;
    end loop;
    if after_values = '{}'::jsonb then
      return new;
    end if;
  end if;

  insert into public.audit_log (table_name, record_id, action, changed_by, details)
  values (
    tg_table_name,
    ((coalesce(new_row, old_row)) ->> 'id')::uuid,
    lower(tg_op),
    (select p.id from public.profiles p where p.id = auth.uid()),
    case tg_op
      when 'INSERT' then jsonb_build_object('after', new_row)
      when 'DELETE' then jsonb_build_object('before', old_row)
      else jsonb_build_object('before', before_values, 'after', after_values)
    end
  );
  return coalesce(new, old);
end;
$$;
revoke all on function private.audit_row() from public, anon, authenticated;

drop trigger if exists vehicles_audit on public.vehicles;
create trigger vehicles_audit
  after insert or update or delete on public.vehicles
  for each row execute function private.audit_row(
    'status', 'fleet_id', 'plate', 'internal_code', 'model_id', 'vin');

drop trigger if exists vehicle_drivers_audit on public.vehicle_drivers;
create trigger vehicle_drivers_audit
  after insert or update or delete on public.vehicle_drivers
  for each row execute function private.audit_row();

drop trigger if exists employees_audit on public.employees;
create trigger employees_audit
  after insert or update or delete on public.employees
  for each row execute function private.audit_row();

drop trigger if exists suppliers_audit on public.suppliers;
create trigger suppliers_audit
  after insert or update or delete on public.suppliers
  for each row execute function private.audit_row();

drop trigger if exists purchase_orders_audit on public.purchase_orders;
create trigger purchase_orders_audit
  after insert or update or delete on public.purchase_orders
  for each row execute function private.audit_row('status');

drop trigger if exists work_orders_audit on public.work_orders;
create trigger work_orders_audit
  after insert or update or delete on public.work_orders
  for each row execute function private.audit_row('status');

drop trigger if exists diagnoses_audit on public.diagnoses;
create trigger diagnoses_audit
  after insert or update or delete on public.diagnoses
  for each row execute function private.audit_row('status');

drop trigger if exists inventory_movements_audit on public.inventory_movements;
create trigger inventory_movements_audit
  after insert on public.inventory_movements
  for each row execute function private.audit_row();
