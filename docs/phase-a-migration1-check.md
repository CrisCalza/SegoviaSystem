# Verificación de la migración 1 de la Fase A en TSGDEV

`20261125140000_catalogs_and_people.sql` se aplicó en TSGDEV durante el `db push` de la migración de roles, mientras se escribía la Fase A. El archivo se creó completo de una sola vez (13:16:48 del 25/11/2026) y después solo cambió de finales de línea (CRLF a LF), nunca de contenido, antes del commit `27f4ca0`. Esta página permite comprobarlo punto por punto.

## Cómo usarla

1. Abre `supabase/tests/phase-a-migration1-check.sql` y corre **cada consulta por separado** en el SQL Editor de TSGDEV. Todas son de solo lectura.
2. Compara cada resultado con la tabla de abajo, generada en PGlite aplicando las migraciones del repositorio hasta `20261125140000` (el estado actual de TSGDEV).
3. Diferencias que **no** cuentan:
   - el orden de las filas, si alguna consulta lo deja empatado;
   - en Q8, el formato de `pg_get_functiondef` (lo que importa es `md5_lf` de Q7);
   - privilegios de `postgres`, `service_role` o `supabase_*` (las consultas ya los excluyen).
4. Q7: si `md5_lf` coincide, el cuerpo de la función es idéntico al del archivo. Si `md5` no coincide pero `md5_lf` sí, la copia aplicada tenía finales de línea CRLF: es el mismo código. `apply_catalog_security` **no** debe aparecer.

## Resumen de lo que define el archivo

- **Extensión:** `btree_gist` en el esquema `extensions` (si no existe).
- **`role_capabilities`:** el `CHECK` de `capability` pasa a 17 valores (las 15 de la migración de roles más `catalogs.manage` y `employees.manage`); se insertan esas dos para `fleet_admin` y `manager` con `on conflict do nothing`.
- **`employee_roles`:** `id uuid` PK `gen_random_uuid()`, `code text` not null, único, `CHECK code ~ '^[a-z_]{1,30}$'`, `name text` not null (no vacío, ≤ 40), `created_at` y `updated_at timestamptz` not null `now()`. Filas: buyer/Comprador, mechanic/Mecánico, driver/Piloto, administrator/Administrador (`on conflict (code) do nothing`). Trigger `employee_roles_set_updated_at`. RLS; `revoke all` de `public`, `anon` y `authenticated`; `grant select` a `authenticated`; política `employee_roles_select` (`data.read`).
- **`employees`:** `id uuid` PK; `full_name text` not null (no vacío, ≤ 120); `phone text` (≤ 30); `role_id uuid` not null → `employee_roles` on delete restrict; `supervisor_id uuid` → `employees` on delete set null; `profile_id uuid` único → `profiles` on delete set null; `is_active boolean` not null `true`; `created_at`/`updated_at`; `CHECK employees_supervisor_not_self`. Índices `employees_role_id_idx` y `employees_supervisor_id_idx`. Triggers `employees_set_updated_at`, `employees_prevent_cycle` (before insert or update of `supervisor_id`) y `employees_guard_profile` (before insert or update). RLS; `select, insert, update, delete` a `authenticated`; políticas `employees_select` (`data.read`) e `employees_insert/update/delete` (`employees.manage`).
- **`vehicle_models`:** `brand` y `model text` not null (no vacíos, ≤ 40); índice único `vehicle_models_brand_model_key (lower(brand), lower(model))`.
- **`part_categories`:** `name text` not null (no vacío, ≤ 60); índice único `part_categories_name_key (lower(name))`.
- **`units_of_measure`:** `code text` not null, único (no vacío, ≤ 20); `name text` not null (no vacío, ≤ 40).
- **`maintenance_types`:** `name text` not null (no vacío, ≤ 80), `description text` (≤ 500), `frequency_months integer` (1 a 24), `is_active boolean` not null `true`; índice único `maintenance_types_name_key (lower(name))`.
- Los cuatro catálogos: `id`, `created_at`, `updated_at` como arriba; trigger `*_set_updated_at`; RLS; `select, insert, update, delete` a `authenticated`; políticas `*_select` (`data.read`) y `*_insert/update/delete` (`catalogs.manage`).
- **Funciones:** `employees_prevent_cycle()` y `employees_guard_profile()`, plpgsql, security invoker, `search_path = ''`, `execute` revocado a `public`, `anon` y `authenticated` (solo las usan los triggers). `apply_catalog_security(regclass, text)` es auxiliar y se borra al final.
- **Comentarios** en las seis tablas (Q11).

## Resultados esperados

### Q1. Columns of the six tables (type, null, default).

| table_name        | ordinal_position | column_name      | data_type                | is_nullable | column_default    |
| ----------------- | ---------------- | ---------------- | ------------------------ | ----------- | ----------------- |
| employee_roles    | 1                | id               | uuid                     | NO          | gen_random_uuid() |
| employee_roles    | 2                | code             | text                     | NO          | null              |
| employee_roles    | 3                | name             | text                     | NO          | null              |
| employee_roles    | 4                | created_at       | timestamp with time zone | NO          | now()             |
| employee_roles    | 5                | updated_at       | timestamp with time zone | NO          | now()             |
| employees         | 1                | id               | uuid                     | NO          | gen_random_uuid() |
| employees         | 2                | full_name        | text                     | NO          | null              |
| employees         | 3                | phone            | text                     | YES         | null              |
| employees         | 4                | role_id          | uuid                     | NO          | null              |
| employees         | 5                | supervisor_id    | uuid                     | YES         | null              |
| employees         | 6                | profile_id       | uuid                     | YES         | null              |
| employees         | 7                | is_active        | boolean                  | NO          | true              |
| employees         | 8                | created_at       | timestamp with time zone | NO          | now()             |
| employees         | 9                | updated_at       | timestamp with time zone | NO          | now()             |
| maintenance_types | 1                | id               | uuid                     | NO          | gen_random_uuid() |
| maintenance_types | 2                | name             | text                     | NO          | null              |
| maintenance_types | 3                | description      | text                     | YES         | null              |
| maintenance_types | 4                | frequency_months | integer                  | YES         | null              |
| maintenance_types | 5                | is_active        | boolean                  | NO          | true              |
| maintenance_types | 6                | created_at       | timestamp with time zone | NO          | now()             |
| maintenance_types | 7                | updated_at       | timestamp with time zone | NO          | now()             |
| part_categories   | 1                | id               | uuid                     | NO          | gen_random_uuid() |
| part_categories   | 2                | name             | text                     | NO          | null              |
| part_categories   | 3                | created_at       | timestamp with time zone | NO          | now()             |
| part_categories   | 4                | updated_at       | timestamp with time zone | NO          | now()             |
| units_of_measure  | 1                | id               | uuid                     | NO          | gen_random_uuid() |
| units_of_measure  | 2                | code             | text                     | NO          | null              |
| units_of_measure  | 3                | name             | text                     | NO          | null              |
| units_of_measure  | 4                | created_at       | timestamp with time zone | NO          | now()             |
| units_of_measure  | 5                | updated_at       | timestamp with time zone | NO          | now()             |
| vehicle_models    | 1                | id               | uuid                     | NO          | gen_random_uuid() |
| vehicle_models    | 2                | brand            | text                     | NO          | null              |
| vehicle_models    | 3                | model            | text                     | NO          | null              |
| vehicle_models    | 4                | created_at       | timestamp with time zone | NO          | now()             |
| vehicle_models    | 5                | updated_at       | timestamp with time zone | NO          | now()             |

### Q2. Constraints (primary keys, unique, foreign keys with their on delete, checks),

| table_name        | conname                                  | contype | definition                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ---------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| employee_roles    | employee_roles_code_check                | c       | CHECK ((code ~ '^[a-z_]{1,30}$'::text))                                                                                                                                                                                                                                                                                                                                                                                                              |
| employee_roles    | employee_roles_code_key                  | u       | UNIQUE (code)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| employee_roles    | employee_roles_name_check                | c       | CHECK (((btrim(name) <> ''::text) AND (char_length(name) <= 40)))                                                                                                                                                                                                                                                                                                                                                                                    |
| employee_roles    | employee_roles_pkey                      | p       | PRIMARY KEY (id)                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| employees         | employees_full_name_check                | c       | CHECK (((btrim(full_name) <> ''::text) AND (char_length(full_name) <= 120)))                                                                                                                                                                                                                                                                                                                                                                         |
| employees         | employees_phone_check                    | c       | CHECK ((char_length(phone) <= 30))                                                                                                                                                                                                                                                                                                                                                                                                                   |
| employees         | employees_pkey                           | p       | PRIMARY KEY (id)                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| employees         | employees_profile_id_fkey                | f       | FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE SET NULL                                                                                                                                                                                                                                                                                                                                                                                  |
| employees         | employees_profile_id_key                 | u       | UNIQUE (profile_id)                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| employees         | employees_role_id_fkey                   | f       | FOREIGN KEY (role_id) REFERENCES employee_roles(id) ON DELETE RESTRICT                                                                                                                                                                                                                                                                                                                                                                               |
| employees         | employees_supervisor_id_fkey             | f       | FOREIGN KEY (supervisor_id) REFERENCES employees(id) ON DELETE SET NULL                                                                                                                                                                                                                                                                                                                                                                              |
| employees         | employees_supervisor_not_self            | c       | CHECK (((supervisor_id IS NULL) OR (supervisor_id <> id)))                                                                                                                                                                                                                                                                                                                                                                                           |
| maintenance_types | maintenance_types_description_check      | c       | CHECK ((char_length(description) <= 500))                                                                                                                                                                                                                                                                                                                                                                                                            |
| maintenance_types | maintenance_types_frequency_months_check | c       | CHECK (((frequency_months >= 1) AND (frequency_months <= 24)))                                                                                                                                                                                                                                                                                                                                                                                       |
| maintenance_types | maintenance_types_name_check             | c       | CHECK (((btrim(name) <> ''::text) AND (char_length(name) <= 80)))                                                                                                                                                                                                                                                                                                                                                                                    |
| maintenance_types | maintenance_types_pkey                   | p       | PRIMARY KEY (id)                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| part_categories   | part_categories_name_check               | c       | CHECK (((btrim(name) <> ''::text) AND (char_length(name) <= 60)))                                                                                                                                                                                                                                                                                                                                                                                    |
| part_categories   | part_categories_pkey                     | p       | PRIMARY KEY (id)                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| role_capabilities | role_capabilities_capability_check       | c       | CHECK ((capability = ANY (ARRAY['data.read'::text, 'fleets.manage'::text, 'vehicles.create'::text, 'vehicles.edit'::text, 'vehicles.delete'::text, 'files.upload'::text, 'files.delete'::text, 'parts.create'::text, 'parts.edit'::text, 'parts.delete'::text, 'maintenances.create'::text, 'maintenances.edit'::text, 'maintenances.delete'::text, 'users.manage'::text, 'demo.delete'::text, 'catalogs.manage'::text, 'employees.manage'::text]))) |
| role_capabilities | role_capabilities_pkey                   | p       | PRIMARY KEY (role, capability)                                                                                                                                                                                                                                                                                                                                                                                                                       |
| role_capabilities | role_capabilities_role_check             | c       | CHECK ((role = ANY (ARRAY['fleet_admin'::text, 'manager'::text, 'operator'::text, 'operations'::text, 'driver'::text, 'observer'::text])))                                                                                                                                                                                                                                                                                                           |
| units_of_measure  | units_of_measure_code_check              | c       | CHECK (((btrim(code) <> ''::text) AND (char_length(code) <= 20)))                                                                                                                                                                                                                                                                                                                                                                                    |
| units_of_measure  | units_of_measure_code_key                | u       | UNIQUE (code)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| units_of_measure  | units_of_measure_name_check              | c       | CHECK (((btrim(name) <> ''::text) AND (char_length(name) <= 40)))                                                                                                                                                                                                                                                                                                                                                                                    |
| units_of_measure  | units_of_measure_pkey                    | p       | PRIMARY KEY (id)                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| vehicle_models    | vehicle_models_brand_check               | c       | CHECK (((btrim(brand) <> ''::text) AND (char_length(brand) <= 40)))                                                                                                                                                                                                                                                                                                                                                                                  |
| vehicle_models    | vehicle_models_model_check               | c       | CHECK (((btrim(model) <> ''::text) AND (char_length(model) <= 40)))                                                                                                                                                                                                                                                                                                                                                                                  |
| vehicle_models    | vehicle_models_pkey                      | p       | PRIMARY KEY (id)                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### Q3. Indexes.

| tablename         | indexname                      | indexdef                                                                                                             |
| ----------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| employee_roles    | employee_roles_code_key        | CREATE UNIQUE INDEX employee_roles_code_key ON public.employee_roles USING btree (code)                              |
| employee_roles    | employee_roles_pkey            | CREATE UNIQUE INDEX employee_roles_pkey ON public.employee_roles USING btree (id)                                    |
| employees         | employees_pkey                 | CREATE UNIQUE INDEX employees_pkey ON public.employees USING btree (id)                                              |
| employees         | employees_profile_id_key       | CREATE UNIQUE INDEX employees_profile_id_key ON public.employees USING btree (profile_id)                            |
| employees         | employees_role_id_idx          | CREATE INDEX employees_role_id_idx ON public.employees USING btree (role_id)                                         |
| employees         | employees_supervisor_id_idx    | CREATE INDEX employees_supervisor_id_idx ON public.employees USING btree (supervisor_id)                             |
| maintenance_types | maintenance_types_name_key     | CREATE UNIQUE INDEX maintenance_types_name_key ON public.maintenance_types USING btree (lower(name))                 |
| maintenance_types | maintenance_types_pkey         | CREATE UNIQUE INDEX maintenance_types_pkey ON public.maintenance_types USING btree (id)                              |
| part_categories   | part_categories_name_key       | CREATE UNIQUE INDEX part_categories_name_key ON public.part_categories USING btree (lower(name))                     |
| part_categories   | part_categories_pkey           | CREATE UNIQUE INDEX part_categories_pkey ON public.part_categories USING btree (id)                                  |
| units_of_measure  | units_of_measure_code_key      | CREATE UNIQUE INDEX units_of_measure_code_key ON public.units_of_measure USING btree (code)                          |
| units_of_measure  | units_of_measure_pkey          | CREATE UNIQUE INDEX units_of_measure_pkey ON public.units_of_measure USING btree (id)                                |
| vehicle_models    | vehicle_models_brand_model_key | CREATE UNIQUE INDEX vehicle_models_brand_model_key ON public.vehicle_models USING btree (lower(brand), lower(model)) |
| vehicle_models    | vehicle_models_pkey            | CREATE UNIQUE INDEX vehicle_models_pkey ON public.vehicle_models USING btree (id)                                    |

### Q4. Triggers.

| table_name        | tgname                           | definition                                                                                                                                                  |
| ----------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| employee_roles    | employee_roles_set_updated_at    | CREATE TRIGGER employee_roles_set_updated_at BEFORE UPDATE ON public.employee_roles FOR EACH ROW EXECUTE FUNCTION set_updated_at()                          |
| employees         | employees_guard_profile          | CREATE TRIGGER employees_guard_profile BEFORE INSERT OR UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION employees_guard_profile()                  |
| employees         | employees_prevent_cycle          | CREATE TRIGGER employees_prevent_cycle BEFORE INSERT OR UPDATE OF supervisor_id ON public.employees FOR EACH ROW EXECUTE FUNCTION employees_prevent_cycle() |
| employees         | employees_set_updated_at         | CREATE TRIGGER employees_set_updated_at BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION set_updated_at()                                    |
| maintenance_types | maintenance_types_set_updated_at | CREATE TRIGGER maintenance_types_set_updated_at BEFORE UPDATE ON public.maintenance_types FOR EACH ROW EXECUTE FUNCTION set_updated_at()                    |
| part_categories   | part_categories_set_updated_at   | CREATE TRIGGER part_categories_set_updated_at BEFORE UPDATE ON public.part_categories FOR EACH ROW EXECUTE FUNCTION set_updated_at()                        |
| units_of_measure  | units_of_measure_set_updated_at  | CREATE TRIGGER units_of_measure_set_updated_at BEFORE UPDATE ON public.units_of_measure FOR EACH ROW EXECUTE FUNCTION set_updated_at()                      |
| vehicle_models    | vehicle_models_set_updated_at    | CREATE TRIGGER vehicle_models_set_updated_at BEFORE UPDATE ON public.vehicle_models FOR EACH ROW EXECUTE FUNCTION set_updated_at()                          |

### Q5. RLS enabled and policies.

| table_name        | rls_enabled |
| ----------------- | ----------- |
| employee_roles    | true        |
| employees         | true        |
| maintenance_types | true        |
| part_categories   | true        |
| units_of_measure  | true        |
| vehicle_models    | true        |

| tablename         | policyname               | cmd    | roles           | qual                                                                 | with_check                                                           |
| ----------------- | ------------------------ | ------ | --------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| employee_roles    | employee_roles_select    | SELECT | {authenticated} | ( SELECT has_capability('data.read'::text) AS has_capability)        | null                                                                 |
| employees         | employees_delete         | DELETE | {authenticated} | ( SELECT has_capability('employees.manage'::text) AS has_capability) | null                                                                 |
| employees         | employees_insert         | INSERT | {authenticated} | null                                                                 | ( SELECT has_capability('employees.manage'::text) AS has_capability) |
| employees         | employees_select         | SELECT | {authenticated} | ( SELECT has_capability('data.read'::text) AS has_capability)        | null                                                                 |
| employees         | employees_update         | UPDATE | {authenticated} | ( SELECT has_capability('employees.manage'::text) AS has_capability) | ( SELECT has_capability('employees.manage'::text) AS has_capability) |
| maintenance_types | maintenance_types_delete | DELETE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | null                                                                 |
| maintenance_types | maintenance_types_insert | INSERT | {authenticated} | null                                                                 | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| maintenance_types | maintenance_types_select | SELECT | {authenticated} | ( SELECT has_capability('data.read'::text) AS has_capability)        | null                                                                 |
| maintenance_types | maintenance_types_update | UPDATE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| part_categories   | part_categories_delete   | DELETE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | null                                                                 |
| part_categories   | part_categories_insert   | INSERT | {authenticated} | null                                                                 | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| part_categories   | part_categories_select   | SELECT | {authenticated} | ( SELECT has_capability('data.read'::text) AS has_capability)        | null                                                                 |
| part_categories   | part_categories_update   | UPDATE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| units_of_measure  | units_of_measure_delete  | DELETE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | null                                                                 |
| units_of_measure  | units_of_measure_insert  | INSERT | {authenticated} | null                                                                 | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| units_of_measure  | units_of_measure_select  | SELECT | {authenticated} | ( SELECT has_capability('data.read'::text) AS has_capability)        | null                                                                 |
| units_of_measure  | units_of_measure_update  | UPDATE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| vehicle_models    | vehicle_models_delete    | DELETE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | null                                                                 |
| vehicle_models    | vehicle_models_insert    | INSERT | {authenticated} | null                                                                 | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |
| vehicle_models    | vehicle_models_select    | SELECT | {authenticated} | ( SELECT has_capability('data.read'::text) AS has_capability)        | null                                                                 |
| vehicle_models    | vehicle_models_update    | UPDATE | {authenticated} | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  | ( SELECT has_capability('catalogs.manage'::text) AS has_capability)  |

### Q6. Table privileges of the API roles (anon must have none).

| table_name        | grantee       | privileges                     |
| ----------------- | ------------- | ------------------------------ |
| employee_roles    | authenticated | SELECT                         |
| employees         | authenticated | DELETE, INSERT, SELECT, UPDATE |
| maintenance_types | authenticated | DELETE, INSERT, SELECT, UPDATE |
| part_categories   | authenticated | DELETE, INSERT, SELECT, UPDATE |
| units_of_measure  | authenticated | DELETE, INSERT, SELECT, UPDATE |
| vehicle_models    | authenticated | DELETE, INSERT, SELECT, UPDATE |

### Q7. Functions of the migration: options, privileges and a hash of the body. md5_lf ignores

| proname                 | security_definer | settings             | anon_execute | authenticated_execute | md5                              | md5_lf                           |
| ----------------------- | ---------------- | -------------------- | ------------ | --------------------- | -------------------------------- | -------------------------------- |
| employees_guard_profile | false            | {"search_path=\"\""} | false        | false                 | 2898cac8efc0b253bdbccae22cef578a | 2898cac8efc0b253bdbccae22cef578a |
| employees_prevent_cycle | false            | {"search_path=\"\""} | false        | false                 | 1a2cf031e821eb1621584c43c1cbd86e | 1a2cf031e821eb1621584c43c1cbd86e |

### Q8. Full text of the two functions (to read side by side with the file if a hash differs).

| proname                 | definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| employees_guard_profile | CREATE OR REPLACE FUNCTION public.employees_guard_profile()⏎ RETURNS trigger⏎ LANGUAGE plpgsql⏎ SET search_path TO ''⏎AS $function$⏎begin⏎ if current_user not in ('authenticated', 'anon') then⏎ return new;⏎ end if;⏎ if (tg_op = 'INSERT' and new.profile_id is not null)⏎ or (tg_op = 'UPDATE' and new.profile_id is distinct from old.profile_id) then⏎ perform public.assert_capability('users.manage');⏎ end if;⏎ return new;⏎end;⏎$function$⏎                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| employees_prevent_cycle | CREATE OR REPLACE FUNCTION public.employees_prevent_cycle()⏎ RETURNS trigger⏎ LANGUAGE plpgsql⏎ SET search_path TO ''⏎AS $function$⏎declare⏎ v_found boolean;⏎begin⏎ if new.supervisor_id is null then⏎ return new;⏎ end if;⏎ if tg_op = 'UPDATE' and new.supervisor_id is not distinct from old.supervisor_id then⏎ return new;⏎ end if;⏎ perform pg_advisory_xact_lock(hashtext('public.employees.hierarchy'));⏎ with recursive chain(id, depth) as (⏎ select new.supervisor_id, 1⏎ union all⏎ select e.supervisor_id, c.depth + 1⏎ from chain c⏎ join public.employees e on e.id = c.id⏎ where e.supervisor_id is not null and c.depth < 1000⏎ )⏎ select exists (select 1 from chain where id = new.id) into v_found;⏎ if v_found then⏎ raise exception 'supervisor_cycle' using detail = 'The supervisor reports, directly or not, to this employee.';⏎ end if;⏎ return new;⏎end;⏎$function$⏎ |

### Q9. Seeded data: employee roles and the two new capabilities.

| code          | name          |
| ------------- | ------------- |
| administrator | Administrador |
| buyer         | Comprador     |
| driver        | Piloto        |
| mechanic      | Mecánico      |

| role        | capability       |
| ----------- | ---------------- |
| fleet_admin | catalogs.manage  |
| fleet_admin | employees.manage |
| manager     | catalogs.manage  |
| manager     | employees.manage |

### Q10. Extension btree_gist and its schema.

| extname    | schema     |
| ---------- | ---------- |
| btree_gist | extensions |

### Q11. Table comments.

| table_name        | comment                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| employee_roles    | Employee roles (buyer, mechanic, driver, administrator). Not app roles: see profiles.role.        |
| employees         | People who work for the business. Not app users, although they may be linked to one (profile_id). |
| maintenance_types | Maintenance types (oil change, air filter). Suggested parts: phase E (maintenance_type_parts).    |
| part_categories   | Part categories (filters, oils, brakes, tires).                                                   |
| units_of_measure  | Units of measure (unit, liter, gallon, set).                                                      |
| vehicle_models    | Vehicle brand and model (vehicles reference it by model_id).                                      |
