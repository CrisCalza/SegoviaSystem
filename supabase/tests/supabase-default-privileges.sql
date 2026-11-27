-- What a new Supabase project grants by default on objects created in "public": everything to
-- anon, authenticated and service_role. A migration that forgets its REVOKE would leak in the
-- real project but not in a bare PGlite, so the invariant test and pnpm security:summary run
-- with these defaults. Not a migration: never run it against a real project.
create role service_role nologin;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
