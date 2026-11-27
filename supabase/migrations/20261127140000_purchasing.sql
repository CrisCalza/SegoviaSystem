-- =============================================================================
-- Phase C (docs/spec, migration 4): purchase orders. Process 3.
--
-- purchase_orders (number from purchase_order_number_seq, shown as OC-000123),
-- purchase_order_items and purchase_order_files (folder purchases/{order_id}/).
-- No diagnosis_id yet: phase D adds it.
--
-- States: draft -> sent -> received, and draft or sent -> cancelled.
--   * draft -> sent: purchases.edit, at least one item and ordered_on.
--   * sent -> received: only receive_purchase_order (migration 5).
--   * draft or sent -> cancelled: purchases.cancel and a note with the reason.
--   * Only a draft is edited; a received or cancelled order never changes.
-- The guard trigger enforces it for API requests (current_user authenticated);
-- receive_purchase_order runs as its owner, the same verifiable technique that
-- protects the odometer (never a session variable). A direct change to the
-- protected state is refused with use_function.
--
-- Capabilities (docs/spec/03-permisos.md): purchases.create, purchases.edit,
-- purchases.receive (Admin, Jefatura, Operario); purchases.cancel,
-- purchases.delete (Admin, Jefatura); inventory.adjust (Admin, Jefatura; used by
-- migration 5).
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
    'inventory.adjust'
  ));

insert into public.role_capabilities (role, capability)
select r, c from (values
  ('fleet_admin', 'purchases.create'), ('fleet_admin', 'purchases.edit'),
  ('fleet_admin', 'purchases.receive'), ('fleet_admin', 'purchases.cancel'),
  ('fleet_admin', 'purchases.delete'), ('fleet_admin', 'inventory.adjust'),
  ('manager', 'purchases.create'), ('manager', 'purchases.edit'),
  ('manager', 'purchases.receive'), ('manager', 'purchases.cancel'),
  ('manager', 'purchases.delete'), ('manager', 'inventory.adjust'),
  ('operator', 'purchases.create'), ('operator', 'purchases.edit'),
  ('operator', 'purchases.receive')
) as v (r, c)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- purchase_orders
-- -----------------------------------------------------------------------------
create sequence if not exists public.purchase_order_number_seq;
revoke all on sequence public.purchase_order_number_seq from public, anon, authenticated;
grant usage on sequence public.purchase_order_number_seq to authenticated;

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number int not null default nextval('public.purchase_order_number_seq'),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  buyer_id uuid not null references public.employees (id) on delete restrict,
  -- Informative [Supuesto 5]; phase E (migration 11) makes it restrict.
  vehicle_id uuid references public.vehicles (id) on delete set null,
  maintenance_id uuid references public.maintenances (id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'received', 'cancelled')),
  ordered_on date,
  received_on date,
  invoice_number text,
  invoice_date date,
  notes text,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_orders_sent_needs_date check (status in ('draft', 'cancelled') or ordered_on is not null),
  constraint purchase_orders_received_needs_invoice check (
    status <> 'received' or (received_on is not null and nullif(btrim(invoice_number), '') is not null)
  )
);
alter sequence public.purchase_order_number_seq owned by public.purchase_orders.number;
create unique index if not exists purchase_orders_number_key on public.purchase_orders (number);
create index if not exists purchase_orders_supplier_status_idx
  on public.purchase_orders (supplier_id, status);
-- The same invoice of the same supplier is received only once.
create unique index if not exists purchase_orders_supplier_invoice_key
  on public.purchase_orders (supplier_id, lower(btrim(invoice_number)))
  where status = 'received';

drop trigger if exists purchase_orders_set_updated_at on public.purchase_orders;
create trigger purchase_orders_set_updated_at
  before update on public.purchase_orders
  for each row execute function public.set_updated_at();

-- Guard: what an API request may change, by state (process 3).
create or replace function public.purchase_orders_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Not an API request (migration, dashboard, or receive_purchase_order).
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.received_on is not null or new.invoice_number is not null then
      raise exception 'use_function' using errcode = 'P0001', detail = 'purchase_orders.status';
    end if;
    new.created_by := auth.uid();
    return new;
  end if;

  -- UPDATE
  if new.number is distinct from old.number or new.created_by is distinct from old.created_by then
    raise exception 'order_not_editable' using errcode = 'P0001';
  end if;
  if new.received_on is distinct from old.received_on
     or new.invoice_number is distinct from old.invoice_number
     or new.invoice_date is distinct from old.invoice_date
     or new.status = 'received' then
    raise exception 'use_function' using errcode = 'P0001', detail = 'receive_purchase_order';
  end if;
  if old.status in ('received', 'cancelled') then
    raise exception 'order_not_editable' using errcode = 'P0001';
  end if;

  if new.status = old.status then
    -- Only a draft is edited.
    if old.status <> 'draft' then
      raise exception 'order_not_editable' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status = 'draft' and new.status = 'sent' then
    if new.ordered_on is null then
      raise exception 'ordered_on_required' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.purchase_order_items i where i.purchase_order_id = old.id) then
      raise exception 'order_without_items' using errcode = 'P0001';
    end if;
    -- Nothing else changes when sending.
    if (new.supplier_id, new.buyer_id, new.vehicle_id, new.maintenance_id)
       is distinct from (old.supplier_id, old.buyer_id, old.vehicle_id, old.maintenance_id) then
      raise exception 'order_not_editable' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status in ('draft', 'sent') and new.status = 'cancelled' then
    perform public.assert_capability('purchases.cancel');
    if nullif(btrim(new.notes), '') is null or new.notes is not distinct from old.notes then
      raise exception 'cancel_reason_required' using errcode = 'P0001';
    end if;
    return new;
  end if;

  raise exception 'invalid_status_change' using errcode = 'P0001',
    detail = old.status || ' -> ' || new.status;
end;
$$;
revoke all on function public.purchase_orders_guard() from public, anon, authenticated;

drop trigger if exists purchase_orders_guard on public.purchase_orders;
create trigger purchase_orders_guard
  before insert or update on public.purchase_orders
  for each row execute function public.purchase_orders_guard();

alter table public.purchase_orders enable row level security;
revoke all on table public.purchase_orders from public, anon, authenticated;
grant select, insert, update, delete on table public.purchase_orders to authenticated;
drop policy if exists purchase_orders_select on public.purchase_orders;
drop policy if exists purchase_orders_insert on public.purchase_orders;
drop policy if exists purchase_orders_update on public.purchase_orders;
drop policy if exists purchase_orders_delete on public.purchase_orders;
create policy purchase_orders_select on public.purchase_orders
  for select to authenticated using ((select public.has_capability('data.read')));
create policy purchase_orders_insert on public.purchase_orders
  for insert to authenticated
  with check ((select public.has_capability('purchases.create')) and status = 'draft');
-- Edit (draft) and send need purchases.edit; cancelling also purchases.cancel (guard).
create policy purchase_orders_update on public.purchase_orders
  for update to authenticated
  using (
    status in ('draft', 'sent')
    and ((select public.has_capability('purchases.edit'))
      or (select public.has_capability('purchases.cancel')))
  )
  with check (
    status in ('draft', 'sent', 'cancelled')
    and ((select public.has_capability('purchases.edit'))
      or (select public.has_capability('purchases.cancel')))
  );
create policy purchase_orders_delete on public.purchase_orders
  for delete to authenticated
  using ((select public.has_capability('purchases.delete')) and status in ('draft', 'cancelled'));

-- -----------------------------------------------------------------------------
-- purchase_order_items: edited only while the order is a draft.
-- -----------------------------------------------------------------------------
create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  part_id uuid not null references public.parts (id) on delete restrict,
  quantity numeric(12,2) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists purchase_order_items_order_part_key
  on public.purchase_order_items (purchase_order_id, part_id);
create index if not exists purchase_order_items_part_id_idx on public.purchase_order_items (part_id);
drop trigger if exists purchase_order_items_set_updated_at on public.purchase_order_items;
create trigger purchase_order_items_set_updated_at
  before update on public.purchase_order_items
  for each row execute function public.set_updated_at();

-- True while the order is a draft (helper for the item policies, caller's privileges).
create or replace function private.purchase_order_is_draft(p_order_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.purchase_orders o where o.id = p_order_id and o.status = 'draft'
  );
$$;
revoke all on function private.purchase_order_is_draft(uuid) from public, anon;
grant execute on function private.purchase_order_is_draft(uuid) to authenticated;

alter table public.purchase_order_items enable row level security;
revoke all on table public.purchase_order_items from public, anon, authenticated;
grant select, insert, update, delete on table public.purchase_order_items to authenticated;
drop policy if exists purchase_order_items_select on public.purchase_order_items;
drop policy if exists purchase_order_items_insert on public.purchase_order_items;
drop policy if exists purchase_order_items_update on public.purchase_order_items;
drop policy if exists purchase_order_items_delete on public.purchase_order_items;
create policy purchase_order_items_select on public.purchase_order_items
  for select to authenticated using ((select public.has_capability('data.read')));
create policy purchase_order_items_insert on public.purchase_order_items
  for insert to authenticated
  with check (
    (select public.has_capability('purchases.edit'))
    and private.purchase_order_is_draft(purchase_order_id)
  );
create policy purchase_order_items_update on public.purchase_order_items
  for update to authenticated
  using (
    (select public.has_capability('purchases.edit'))
    and private.purchase_order_is_draft(purchase_order_id)
  )
  with check (
    (select public.has_capability('purchases.edit'))
    and private.purchase_order_is_draft(purchase_order_id)
  );
create policy purchase_order_items_delete on public.purchase_order_items
  for delete to authenticated
  using (
    (select public.has_capability('purchases.edit'))
    and private.purchase_order_is_draft(purchase_order_id)
  );

-- -----------------------------------------------------------------------------
-- purchase_order_files: invoices and other files, in purchases/{order_id}/.
-- -----------------------------------------------------------------------------
create table if not exists public.purchase_order_files (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  kind text not null check (kind in ('invoice', 'other')),
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists purchase_order_files_storage_path_key
  on public.purchase_order_files (storage_path);
create index if not exists purchase_order_files_order_idx
  on public.purchase_order_files (purchase_order_id);
drop trigger if exists purchase_order_files_set_updated_at on public.purchase_order_files;
create trigger purchase_order_files_set_updated_at
  before update on public.purchase_order_files
  for each row execute function public.set_updated_at();

create or replace function public.purchase_order_files_check_file()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_file_reference(
    new.storage_path, 'purchases/' || new.purchase_order_id::text || '/');
  return new;
end;
$$;
revoke all on function public.purchase_order_files_check_file() from public, anon, authenticated;
drop trigger if exists purchase_order_files_check_file on public.purchase_order_files;
create trigger purchase_order_files_check_file
  before insert on public.purchase_order_files
  for each row execute function public.purchase_order_files_check_file();

drop trigger if exists purchase_order_files_queue_file_deletion on public.purchase_order_files;
create trigger purchase_order_files_queue_file_deletion
  after delete on public.purchase_order_files
  for each row execute function public.queue_storage_deletion_from_row();

alter table public.purchase_order_files enable row level security;
revoke all on table public.purchase_order_files from public, anon, authenticated;
grant select, insert, delete on table public.purchase_order_files to authenticated;
drop policy if exists purchase_order_files_select on public.purchase_order_files;
drop policy if exists purchase_order_files_insert on public.purchase_order_files;
drop policy if exists purchase_order_files_delete on public.purchase_order_files;
create policy purchase_order_files_select on public.purchase_order_files
  for select to authenticated using ((select public.has_capability('data.read')));
create policy purchase_order_files_insert on public.purchase_order_files
  for insert to authenticated with check ((select public.has_capability('files.upload')));
create policy purchase_order_files_delete on public.purchase_order_files
  for delete to authenticated using ((select public.has_capability('files.delete')));

-- -----------------------------------------------------------------------------
-- Functions that list the file tables.
-- -----------------------------------------------------------------------------
create or replace function public.queue_storage_deletion_from_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name in (
    'vehicle_photos', 'part_attachments', 'part_attachments_legacy', 'part_files',
    'purchase_order_files'
  ) then
    insert into public.storage_deletions (storage_path) values (old.storage_path);
  end if;
  return old;
end;
$$;
revoke all on function public.queue_storage_deletion_from_row() from public, anon, authenticated;

create or replace function public.is_valid_vehicle_file_path(object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[] := string_to_array(object_name, '/');
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if array_length(parts, 1) is null then
    return false;
  end if;
  if parts[1] in ('parts', 'purchases') then
    if array_length(parts, 1) <> 3 or parts[2] !~ uuid_pattern or coalesce(parts[3], '') = '' then
      return false;
    end if;
    if parts[1] = 'parts' then
      return exists (select 1 from public.parts p where p.id = parts[2]::uuid);
    end if;
    return exists (select 1 from public.purchase_orders o where o.id = parts[2]::uuid);
  end if;
  if parts[1] !~ uuid_pattern then
    return false;
  end if;
  if not exists (select 1 from public.vehicles where id = parts[1]::uuid) then
    return false;
  end if;
  if parts[2] in ('circulation-card', 'photos', 'plate') then
    return array_length(parts, 1) = 3 and coalesce(parts[3], '') <> '';
  end if;
  if parts[2] = 'parts' and to_regclass('public.parts_legacy') is not null then
    return array_length(parts, 1) = 4
      and parts[3] ~ uuid_pattern
      and coalesce(parts[4], '') <> ''
      and exists (
        select 1 from public.parts_legacy p
        where p.id = parts[3]::uuid and p.vehicle_id = parts[1]::uuid
      );
  end if;
  return false;
end;
$$;

create or replace function private.is_file_referenced(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_path is not null and (
    exists (
      select 1 from public.vehicles v
      where v.circulation_card_path = p_path or v.plate_image_path = p_path
    )
    or exists (select 1 from public.vehicle_photos ph where ph.storage_path = p_path)
    or exists (select 1 from public.part_attachments_legacy pa where pa.storage_path = p_path)
    or exists (select 1 from public.part_files pf where pf.storage_path = p_path)
    or exists (select 1 from public.purchase_order_files pof where pof.storage_path = p_path)
  );
$$;
