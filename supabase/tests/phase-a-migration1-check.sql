-- =============================================================================
-- Read-only checks: what migration 20261125140000_catalogs_and_people created in TSGDEV.
-- Run EACH query on its own in the SQL Editor and compare with the expected results in
-- docs/phase-a-migration1-check.md (generated from the committed file on PGlite).
-- Nothing here writes: only selects from catalogs and the two data tables.
-- =============================================================================

-- Q1. Columns of the six tables (type, null, default).
select table_name, ordinal_position, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('employee_roles', 'employees', 'vehicle_models', 'part_categories',
                     'units_of_measure', 'maintenance_types')
order by table_name, ordinal_position;

-- Q2. Constraints (primary keys, unique, foreign keys with their on delete, checks),
-- including the capability check of role_capabilities.
select conrelid::regclass::text as table_name, conname, contype,
       pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid in ('public.employee_roles'::regclass, 'public.employees'::regclass,
                   'public.vehicle_models'::regclass, 'public.part_categories'::regclass,
                   'public.units_of_measure'::regclass, 'public.maintenance_types'::regclass,
                   'public.role_capabilities'::regclass)
  and contype <> 'n' -- NOT NULL rows exist only in newer PostgreSQL; nullability is in Q1
order by 1, 2;

-- Q3. Indexes.
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('employee_roles', 'employees', 'vehicle_models', 'part_categories',
                    'units_of_measure', 'maintenance_types')
order by tablename, indexname;

-- Q4. Triggers.
select tgrelid::regclass::text as table_name, tgname, pg_get_triggerdef(oid) as definition
from pg_trigger
where not tgisinternal
  and tgrelid in ('public.employee_roles'::regclass, 'public.employees'::regclass,
                  'public.vehicle_models'::regclass, 'public.part_categories'::regclass,
                  'public.units_of_measure'::regclass, 'public.maintenance_types'::regclass)
order by 1, 2;

-- Q5. RLS enabled and policies.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('employee_roles', 'employees', 'vehicle_models', 'part_categories',
                    'units_of_measure', 'maintenance_types')
order by 1;

select tablename, policyname, cmd, roles::text, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('employee_roles', 'employees', 'vehicle_models', 'part_categories',
                    'units_of_measure', 'maintenance_types')
order by tablename, policyname;

-- Q6. Table privileges of the API roles (anon must have none).
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'PUBLIC')
  and table_name in ('employee_roles', 'employees', 'vehicle_models', 'part_categories',
                     'units_of_measure', 'maintenance_types')
group by table_name, grantee
order by table_name, grantee;

-- Q7. Functions of the migration: options, privileges and a hash of the body. md5_lf ignores
-- carriage returns, so a CRLF copy of the same file gives the same md5_lf (and another md5).
-- apply_catalog_security must NOT appear (the migration drops it at the end).
select p.proname,
       p.prosecdef as security_definer,
       p.proconfig::text as settings,
       has_function_privilege('anon', p.oid, 'execute') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_execute,
       md5(p.prosrc) as md5,
       md5(replace(p.prosrc, chr(13), '')) as md5_lf
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('employees_prevent_cycle', 'employees_guard_profile', 'apply_catalog_security')
order by 1;

-- Q8. Full text of the two functions (to read side by side with the file if a hash differs).
select p.proname, pg_get_functiondef(p.oid) as definition
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('employees_prevent_cycle', 'employees_guard_profile')
order by 1;

-- Q9. Seeded data: employee roles and the two new capabilities.
select code, name from public.employee_roles order by code;

select role, capability from public.role_capabilities
where capability in ('catalogs.manage', 'employees.manage')
order by role, capability;

-- Q10. Extension btree_gist and its schema.
select extname, extnamespace::regnamespace::text as schema from pg_extension
where extname = 'btree_gist';

-- Q11. Table comments.
select c.relname as table_name, obj_description(c.oid, 'pg_class') as comment
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('employee_roles', 'employees', 'vehicle_models', 'part_categories',
                    'units_of_measure', 'maintenance_types')
order by 1;
