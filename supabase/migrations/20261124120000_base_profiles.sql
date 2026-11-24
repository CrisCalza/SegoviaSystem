-- =============================================================================
-- Base: shared helpers, user profiles and the is_fleet_admin() check.
--
-- Project rules (TSGDEV was created WITHOUT automatic API grants and WITHOUT
-- automatic RLS), applied in every migration:
--   * RLS is enabled on every table.
--   * Privileges are granted explicitly, only to the "authenticated" role and only
--     what is needed. The "anon" role gets nothing.
--   * Functions get EXECUTE revoked from PUBLIC/anon and granted to authenticated
--     only when the API needs them.
-- =============================================================================

-- New functions in public must not be executable by everyone by default.
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Keeps updated_at current on every UPDATE (attached to each table below and in later migrations).
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Same rule as normalizeCode() in the web app: trim, collapse inner spaces, uppercase.
create function public.normalize_code(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(btrim(value), '\s+', ' ', 'g'));
$$;
revoke all on function public.normalize_code(text) from public, anon;
grant execute on function public.normalize_code(text) to authenticated;

-- "Today" for the business: the calendar date in El Salvador, whatever the server time zone.
create function public.sv_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/El_Salvador')::date;
$$;
revoke all on function public.sv_today() from public, anon;
grant execute on function public.sv_today() to authenticated;

-- -----------------------------------------------------------------------------
-- profiles: one row per auth user, with the role used by every policy.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (btrim(full_name) <> '' and char_length(full_name) <= 120),
  role text not null default 'observer'
    check (role in ('fleet_admin', 'operations', 'driver', 'observer')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'App user profile and role. Only an active fleet_admin passes is_fleet_admin().';
comment on column public.profiles.is_active is
  'Inactive users have no access at all, whatever their role.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- is_fleet_admin(): the single authorization check used by every policy.
-- SECURITY DEFINER so it can read profiles without going through the profiles
-- policies (which call it themselves); search_path is pinned for safety.
-- -----------------------------------------------------------------------------
create function public.is_fleet_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'fleet_admin'
      and p.is_active
  );
$$;
revoke all on function public.is_fleet_admin() from public, anon;
grant execute on function public.is_fleet_admin() to authenticated;

comment on function public.is_fleet_admin() is
  'True when the signed-in user has an active fleet_admin profile. Used by every RLS policy.';

-- Policies: every user reads their own profile; an active fleet_admin manages all profiles.
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_admin_select on public.profiles
  for select to authenticated
  using ((select public.is_fleet_admin()));

create policy profiles_admin_insert on public.profiles
  for insert to authenticated
  with check ((select public.is_fleet_admin()));

create policy profiles_admin_update on public.profiles
  for update to authenticated
  using ((select public.is_fleet_admin()))
  with check ((select public.is_fleet_admin()));

create policy profiles_admin_delete on public.profiles
  for delete to authenticated
  using ((select public.is_fleet_admin()));

-- -----------------------------------------------------------------------------
-- New auth users get a profile automatically: observer and INACTIVE, so nobody
-- gets access by accident. An admin (or the setup guide, for the first admin)
-- changes role and is_active afterwards.
-- -----------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, is_active)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Usuario'
    ),
    'observer',
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
