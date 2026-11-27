-- =============================================================================
-- Phase C (docs/spec, migration 5): inventory ledger. Processes 3 and 5.
--
-- inventory_movements is append-only: nobody (no role, no policy) may update or
-- delete a row, and a trigger refuses it even for the table owner. Stock is
-- never stored: it is the sum of quantity_delta (view inventory_stock). This
-- migration creates the kinds purchase and adjustment; phase D adds work.
--
-- Views (security_invoker): inventory_stock, purchase_order_totals,
-- part_last_purchase_price.
-- Functions (security definer, capability checked inside, one transaction):
--   receive_purchase_order(p_order_id, p_invoice_number, p_invoice_date)
--   adjust_inventory(p_part_id, p_quantity_delta, p_reason)
--
-- Safe to run more than once.
-- =============================================================================

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.parts (id) on delete restrict,
  quantity_delta numeric(12,2) not null check (quantity_delta <> 0),
  kind text not null check (kind in ('purchase', 'adjustment')),
  purchase_order_item_id uuid references public.purchase_order_items (id) on delete restrict,
  reason text,
  moved_on date not null default public.sv_today(),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint inventory_movements_kind_rules check (
    (kind = 'purchase' and quantity_delta > 0 and purchase_order_item_id is not null
      and reason is null)
    or (kind = 'adjustment' and purchase_order_item_id is null
      and char_length(btrim(coalesce(reason, ''))) >= 5)
  )
);
comment on table public.inventory_movements is
  'Inventory ledger: append-only. Stock = sum(quantity_delta) per part (view inventory_stock).';
create index if not exists inventory_movements_part_moved_idx
  on public.inventory_movements (part_id, moved_on);
-- One purchase movement per purchase item.
create unique index if not exists inventory_movements_purchase_item_key
  on public.inventory_movements (purchase_order_item_id) where kind = 'purchase';

-- Append-only, even for the owner and the definer functions.
create or replace function public.inventory_movements_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'append_only' using errcode = 'P0001', detail = 'inventory_movements';
end;
$$;
revoke all on function public.inventory_movements_append_only() from public, anon, authenticated;
drop trigger if exists inventory_movements_append_only on public.inventory_movements;
create trigger inventory_movements_append_only
  before update or delete on public.inventory_movements
  for each row execute function public.inventory_movements_append_only();
drop trigger if exists inventory_movements_no_truncate on public.inventory_movements;
create trigger inventory_movements_no_truncate
  before truncate on public.inventory_movements
  for each statement execute function public.inventory_movements_append_only();

alter table public.inventory_movements enable row level security;
revoke all on table public.inventory_movements from public, anon, authenticated;
grant select on table public.inventory_movements to authenticated;
-- Supabase grants everything on new tables to service_role by default: not on the ledger.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'revoke update, delete, truncate on table public.inventory_movements from service_role';
  end if;
end;
$$;
drop policy if exists inventory_movements_select on public.inventory_movements;
create policy inventory_movements_select on public.inventory_movements
  for select to authenticated using ((select public.has_capability('data.read')));

-- -----------------------------------------------------------------------------
-- Views.
-- -----------------------------------------------------------------------------
create or replace view public.inventory_stock
with (security_invoker = true)
as
select
  p.id as part_id,
  coalesce(sum(m.quantity_delta), 0)::numeric(12,2) as stock,
  p.min_stock,
  coalesce(sum(m.quantity_delta), 0) < p.min_stock as below_min
from public.parts p
left join public.inventory_movements m on m.part_id = p.id
group by p.id, p.min_stock;

create or replace view public.purchase_order_totals
with (security_invoker = true)
as
select
  o.id as purchase_order_id,
  count(i.id)::integer as items_count,
  coalesce(sum(i.quantity * i.unit_price), 0)::numeric(14,2) as total
from public.purchase_orders o
left join public.purchase_order_items i on i.purchase_order_id = o.id
group by o.id;

-- Price of the most recent item of a received order, per part [Supuesto 6].
create or replace view public.part_last_purchase_price
with (security_invoker = true)
as
select distinct on (i.part_id)
  i.part_id,
  i.unit_price,
  o.received_on
from public.purchase_order_items i
join public.purchase_orders o on o.id = i.purchase_order_id
where o.status = 'received'
order by i.part_id, o.received_on desc, o.number desc;

revoke all on table public.inventory_stock from public, anon, authenticated;
revoke all on table public.purchase_order_totals from public, anon, authenticated;
revoke all on table public.part_last_purchase_price from public, anon, authenticated;
grant select on table public.inventory_stock to authenticated;
grant select on table public.purchase_order_totals to authenticated;
grant select on table public.part_last_purchase_price to authenticated;

-- -----------------------------------------------------------------------------
-- receive_purchase_order: the whole order enters the inventory, or nothing does.
-- -----------------------------------------------------------------------------
create or replace function public.receive_purchase_order(
  p_order_id uuid,
  p_invoice_number text,
  p_invoice_date date
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.purchase_orders;
  created integer;
begin
  perform public.assert_capability('purchases.receive');
  select * into o from public.purchase_orders where id = p_order_id for update;
  if not found or o.status <> 'sent' then
    raise exception 'order_not_sent' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.purchase_order_items i where i.purchase_order_id = o.id) then
    raise exception 'order_without_items' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_invoice_number), '') is null then
    raise exception 'invoice_number_required' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.purchase_orders x
    where x.supplier_id = o.supplier_id and x.status = 'received' and x.id <> o.id
      and lower(btrim(x.invoice_number)) = lower(btrim(p_invoice_number))
  ) then
    raise exception 'duplicate_invoice' using errcode = 'P0001';
  end if;

  insert into public.inventory_movements
    (part_id, quantity_delta, kind, purchase_order_item_id, created_by)
  select i.part_id, i.quantity, 'purchase', i.id, auth.uid()
  from public.purchase_order_items i
  where i.purchase_order_id = o.id;
  get diagnostics created = row_count;

  update public.purchase_orders
  set status = 'received',
      received_on = public.sv_today(),
      invoice_number = btrim(p_invoice_number),
      invoice_date = p_invoice_date
  where id = o.id;

  return created;
end;
$$;
revoke all on function public.receive_purchase_order(uuid, text, date) from public, anon;
grant execute on function public.receive_purchase_order(uuid, text, date) to authenticated;

-- -----------------------------------------------------------------------------
-- adjust_inventory: an adjustment with its reason; stock never below zero.
-- -----------------------------------------------------------------------------
create or replace function public.adjust_inventory(
  p_part_id uuid,
  p_quantity_delta numeric,
  p_reason text
)
returns public.inventory_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_stock numeric;
  created public.inventory_movements;
begin
  perform public.assert_capability('inventory.adjust');
  -- Serialize the movements of one part (stock check and insert).
  perform pg_advisory_xact_lock(hashtext('inventory:' || coalesce(p_part_id::text, '')));
  if not exists (select 1 from public.parts p where p.id = p_part_id and p.is_active) then
    raise exception 'invalid_part' using errcode = 'P0001';
  end if;
  if p_quantity_delta is null or p_quantity_delta = 0 then
    raise exception 'invalid_quantity' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select coalesce(sum(m.quantity_delta), 0) into current_stock
  from public.inventory_movements m where m.part_id = p_part_id;
  if current_stock + p_quantity_delta < 0 then
    raise exception 'negative_stock' using errcode = 'P0001',
      detail = current_stock::text;
  end if;
  insert into public.inventory_movements (part_id, quantity_delta, kind, reason, created_by)
  values (p_part_id, round(p_quantity_delta, 2), 'adjustment', btrim(p_reason), auth.uid())
  returning * into created;
  return created;
end;
$$;
revoke all on function public.adjust_inventory(uuid, numeric, text) from public, anon;
grant execute on function public.adjust_inventory(uuid, numeric, text) to authenticated;
