-- =============================================================================
-- Revoke EXECUTE on public.rls_auto_enable().
--
-- Supabase creates this SECURITY DEFINER function for its "automatic RLS" project
-- option; it is not part of our migrations and it was created before our
-- "alter default privileges", so anon and authenticated could call it through
-- /rest/v1/rpc/rls_auto_enable (security advisor 0028 / 0029). Nobody in the app
-- needs it. Only the grants change: the function itself (and whatever trigger uses
-- it) stays as Supabase made it.
--
-- The function does not exist everywhere (for example in the PGlite tests), so the
-- revoke only runs when it is there.
-- =============================================================================

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
