# Traspaso: ejecución completa (conexión a Supabase y Fases B a E)

Estado al 2026-11-27. Léelo junto con `docs/progress.md`, que tiene el estado de cada paso. **Nada se aplicó en TSGDEV**: las migraciones nuevas, `pnpm security:check` y `pnpm test:supabase` los corre la persona (comandos en `docs/ejecucion-final.md` al terminar el paso 5).

## Estado de cierre (2026-11-28)

- **TSGDEV:** las 20 migraciones del repositorio aplicadas, hasta `20261128900000_drop_legacy_parts`. Migraciones nuevas desde `20261129000000` (decisión 196).
- **Control de cierre:** `pnpm security:check` completo en verde: 824 de 824, todas las secciones y los seis roles, limpieza sin restos y tabla de estado en OK. ROL-02 y CON-02 en Hecho (decisión 200).
- **Contrato:** `pnpm test:supabase` en verde, 69 de 69 (2026-11-29); filas de las fases A y B y CON-03 en Hecho (decisión 207).
- **Migración nueva sin aplicar:** `20261129000000_reject_diagnosis` (decisión 208); comandos en `docs/ejecucion-final.md`, sección 0.
- **2026-11-30, VEH-11 y panel:** pestaña Compatibles en la ficha, panel de `/flotas` en una cuadrícula de seis tarjetas y pestañas cortas (decisiones 209 a 217). Sin migración. Falta `pnpm test:supabase` con los cinco casos nuevos (`contract-compatible.ts`) y la aceptación "Repuestos compatibles" de `acceptance-supabase.md`.
- **Lo que falta, en este orden:**
  1. Recargar el seed: TSGDEV no tiene aún los datos de ejemplo de las fases B a E (`docs/ejecucion-final.md`, sección 4).
  2. La aceptación manual de `docs/acceptance-supabase.md`, con `VITE_DATA_MODE=supabase` y `VITE_AUTH_MODE=supabase`.
     Con esas evidencias, las filas Parcial de `docs/features.md` pasan a Hecho.
- **Pruebas contra TSGDEV:** limpian en el orden de `supabase/tests/cleanup-plan.mjs`, se detienen si hay restos de corridas anteriores e imprimen un bloque SQL si algo queda (decisiones 193 a 199).

## Paso 0: invariantes de seguridad (hecho)

- `apps/web/src/data/supabase/invariants.test.ts`: RLS en toda tabla, vistas `security_invoker`, nada para `anon` ni `PUBLIC` (con los privilegios por defecto de Supabase simulados), `search_path` fijo, funciones de `supabase/tests/allowed-functions.json`, tablas de solo agregar y columnas de archivo cubiertas.
- `pnpm security:summary` escribe `docs/security-review.md`; una prueba exige que esté al día.

## Paso 1: flota y mantenimiento conectados a Supabase (hecho, pendiente de TSGDEV)

| Área        | Cambio                                                                                                                                                                                         | Archivos                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Migración   | `20261127120000_storage_rollback_own_upload`: el que subió un objeto lo puede borrar durante una hora si nada lo referencia (`private.is_file_referenced`)                                     | `supabase/migrations/`, PGlite `storage-rollback.test.ts`, casos en `security-check.mjs`    |
| Modos       | `VITE_DATA_MODE=supabase` exige `VITE_AUTH_MODE=supabase`; si falta una variable, la app dice cuál                                                                                             | `data/services.ts` (`configProblems`), `pages/ConfigErrorPage.tsx`                          |
| Adaptadores | Flotas, vehículos con archivos y fotos, mantenimientos (`complete_maintenance`), empleados, catálogos, pilotos (`assign_vehicle_driver`, `end_vehicle_driver`), Usuarios, vehículos de ejemplo | `data/supabase/*`                                                                           |
| Errores     | Traductor por tabla; 0 filas = sin permiso o ya no existe; sesión expirada lleva al login                                                                                                      | `error-translator.ts`, `rows.ts`, `index.ts`                                                |
| Archivos    | Subir y luego registrar (o borrar lo subido); URLs firmadas por lote con caché de 50 min; vaciado de la cola por vehículo                                                                      | `supabase-file-storage.ts`, `signed-url-batcher.ts`, `features/files/api.ts` (`useFileUrl`) |
| Pantallas   | Pestaña Repuestos con la nota en modo Supabase; "Borrar vehículos de ejemplo"; imagen de respaldo                                                                                              | `VehicleDetailPage.tsx`, `DeleteSampleVehiclesButton.tsx`, `StoredImage.tsx`                |
| Pruebas     | Contrato de repositorios (CI en la capa de ejemplo) y `pnpm test:supabase` (manual, TSGDEV)                                                                                                    | `data/contract/*`, `supabase/tests/contract-runner.mjs`, `vitest.supabase.config.ts`        |
| Docs        | `docs/deploy.md`, `docs/acceptance-supabase.md`, Fase F eliminada de la especificación                                                                                                         | `docs/spec/06-fases-y-prompts.md`                                                           |

Decisiones 140 a 155 en `docs/decisions.md`.

## Paso 2: Fase B, catálogo de repuestos y proveedores (hecho, pendiente de TSGDEV)

| Área          | Cambio                                                                                                                                                                                                                   | Archivos                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Migración     | Tablas viejas a `*_legacy`; `parts` (catálogo), `part_files`, `part_compatibility`, `suppliers`, `supplier_branches`, `salespeople`, `salesperson_assignments`, `supplier_parts`; `move_salesperson`; `suppliers.manage` | `20261127130000_parts_and_suppliers.sql`          |
| Borrado final | Las tablas `*_legacy` se borran en la última migración de la corrida                                                                                                                                                     | `20261128900000_drop_legacy_parts.sql`            |
| Datos         | `PartRepository` (catálogo) y `SupplierRepository` en las dos capas                                                                                                                                                      | `data/types.ts`, `data/mock/*`, `data/supabase/*` |
| Pantallas     | `/repuestos`, `/repuestos/nuevo`, `/repuestos/:id`, `/proveedores`, `/proveedores/nuevo`, `/proveedores/:id` (Datos, Sucursales, Vendedores, Repuestos que vende)                                                        | `features/parts`, `features/suppliers`            |
| Pruebas       | PGlite, contrato, Vitest, Playwright, `security-check-phases.mjs`                                                                                                                                                        | ver `docs/progress.md`                            |

Decisiones 156 a 166.

## Paso 3: Fase C, compras e inventario (cierre parcial)

Hechos la base (`20261127140000_purchasing`, `20261127150000_inventory_core`), la capa de datos en los dos modos, el seed y las pruebas (PGlite, contrato, `security-check-phases.mjs`). Pantallas `/compras` e `/inventario` hechas con su Playwright (`e2e/phase-c.spec.ts`). Decisiones 167 a 174; la 172 explica por qué en TSGDEV no se reciben compras ni se hacen ajustes desde los scripts (el libro es de solo agregar).

## Paso 5: Fase E, mantenimiento con tipo, baja de vehículos y auditoría (hecho, pendiente de TSGDEV)

| Área        | Cambio                                                                                                                                              | Archivos                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Migraciones | Tipo en mantenimientos y repuestos sugeridos; `create_work_order_for_maintenance`; `audit_log` de solo agregar con triggers; retención de vehículos | `20261127200000` a `20261127220000`                                                                    |
| Datos       | `MaintenanceTypePartRepository`, `AuditRepository`, `WorkOrderRepository.createForMaintenance` en las dos capas                                     | `mock-audit.ts`, `supabase-workshop-repository.ts`                                                     |
| Pantallas   | Repuestos sugeridos, tipo al programar, orden desde un mantenimiento, baja con fuera de servicio, `/auditoria`, tablero                             | `features/catalogs`, `features/maintenances`, `features/workshop`, `features/audit`, `features/fleets` |
| Pruebas     | PGlite, contrato, Vitest, Playwright, `security-check-phases.mjs`                                                                                   | ver `docs/progress.md`                                                                                 |

Decisiones 184 a 192. Comandos para aplicar todo en `docs/ejecucion-final.md`.

## Paso 4: Fase D, diagnósticos y órdenes de trabajo (hecho, pendiente de TSGDEV)

| Área        | Cambio                                                                                                                                                                                                                                                                                             | Archivos                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Migraciones | `diagnoses`, `diagnosis_items`, `purchase_orders.diagnosis_id`; `work_orders` (OT-000123) y `work_order_items` con guardas; salida `work` en el libro; vistas `work_order_totals` y `vehicle_part_history`; `approve_diagnosis` y `close_work_order`; revisión de la persona (rechazo y comprador) | `20261127160000` a `20261127190000`                                                                      |
| Datos       | `DiagnosisRepository` y `WorkOrderRepository` en las dos capas; errores en español                                                                                                                                                                                                                 | `data/types.ts`, `mock-workshop-repository.ts`, `supabase-workshop-repository.ts`, `error-translator.ts` |
| Pantallas   | Diagnósticos y Órdenes de trabajo (menú Taller), pestañas de la ficha, "Registrar diagnóstico"                                                                                                                                                                                                     | `features/workshop`                                                                                      |
| Pruebas     | PGlite, contrato, Vitest, Playwright, `security-check-phases.mjs`                                                                                                                                                                                                                                  | ver `docs/progress.md`                                                                                   |

Decisiones 175 a 183. La 180 explica por qué en TSGDEV no se aprueba ni se cierra desde los scripts.

# Traspaso anterior: Fase A de la especificación (empleados, catálogos y pilotos)

Estado final de la **Fase A** de `docs/spec/` (migraciones 1 y 2 de `05-plan-de-migracion.md`, proceso 6), al 2026-11-25: **terminada y aplicada en TSGDEV**. El código, las pruebas y la documentación están en `main`. La web sigue en modo de ejemplo.

- **TSGDEV:** las ocho migraciones hasta `20261125140100_vehicles_model_and_drivers` están aplicadas.
  - La migración 1 (`20261125140000`) entró antes de tiempo con el `db push` de la de roles. Se comprobó que coincide con el archivo con `supabase/tests/phase-a-migration1-check.sql` (Q1 a Q11 iguales a `docs/phase-a-migration1-check.md`), así que no hizo falta una migración correctiva.
  - La migración 2 se aplicó sola. Después se recargaron los datos de ejemplo: 25 vehículos, 12 empleados, 31 asignaciones, 8 categorías, 6 unidades y 4 tipos.
  - `vehicle_models` quedó con 6 modelos sin vehículos, creados por el relleno de la migración. El usuario los limpia a mano.
- **Tipos:** `apps/web/src/types/database.ts` está regenerado con `pnpm db:types`; incluye la migración de roles y las dos de la Fase A (commit `7dabc7e`).
- **Prueba de seguridad:** `pnpm security:check` pasó completo contra TSGDEV, con la tabla de estado de la base en OK.
- **Capacidades:** 17 el Admin, 14 la Jefatura y 6 el Operario. `catalogs.manage` y `employees.manage` vienen de la migración 1, con `on conflict do nothing`. La lista esperada está en `supabase/tests/expected-capabilities.json` (decisión 136).

## Fase A: qué se hizo

| Área                | Cambio                                                                                                                                                                                                                                                                                                         | Archivos principales                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Migración 1         | `btree_gist`; `employee_roles` (fijo, solo lectura), `employees` (jerarquía sin ciclos, `profile_id` solo con `users.manage`), `vehicle_models`, `part_categories`, `units_of_measure`, `maintenance_types`; capacidades `catalogs.manage` y `employees.manage` (Admin y Jefatura); una política por operación | `supabase/migrations/20261125140000_catalogs_and_people.sql`                                                   |
| Migración 2         | `vehicles.model_id` rellenado desde `brand`/`model` (que se borran); `vehicle_drivers` con exclusión y rol piloto; vista `vehicle_current_driver`; `assign_vehicle_driver` y `end_vehicle_driver` (security definer, `vehicles.edit` dentro)                                                                   | `supabase/migrations/20261125140100_vehicles_model_and_drivers.sql`                                            |
| Dominio             | Tipos nuevos, jerarquía (`subordinateIds`, `wouldCreateCycle`, `supervisorCandidates`) y reglas de asignación (`assignDriverError`) como funciones puras                                                                                                                                                       | `src/domain/models.ts`, `employees.ts`, `driver-assignments.ts`, `permissions.ts`                              |
| Capa de datos       | `EmployeeRepository`, `CatalogRepositories` (4 catálogos), `VehicleDriverRepository`, `VehicleRepository.moveToFleet`; implementación de ejemplo con las mismas reglas y códigos (`RuleError`); capacidades en `withPermissions`; esqueletos de Supabase con `TODO`                                            | `src/data/types.ts`, `errors.ts`, `permissions-guard.ts`, `mock/*`, `supabase/supabase-*-repository.ts`        |
| Datos de ejemplo    | 6 modelos, 12 empleados con jefes, asignaciones con historial, 8 categorías, 6 unidades, 4 tipos; clave `segovia.mock.v6`; `seed.sql` resuelve modelos y roles por su llave natural                                                                                                                            | `src/data/seed.ts`, `src/data/supabase/seed-sql.ts`, `supabase/seed.sql`                                       |
| Pantallas           | Pestaña **Pilotos** en la ficha; **Empleados** (`/empleados`, `/empleados/nuevo`, `/empleados/:id`); **Catálogos** (`/catalogos`, cuatro pestañas); selector de modelo en el formulario de vehículo; filtro por modelo y **Trasladar a otra flota** en la lista; menú por grupos                               | `src/features/drivers`, `employees`, `catalogs`, `vehicles/VehiclesPage.tsx`, `components/layout/NavLinks.tsx` |
| Prueba de seguridad | Casos de la Fase A sobre objetos temporales (modelo, pilotos, mecánico, filas de catálogo y empleado por rol), errores del proceso 6, nadie escribe `vehicle_drivers` directo, vínculo de cuenta solo Admin; limpieza en `finally`                                                                             | `supabase/tests/security-check.mjs`                                                                            |
| Especificación      | Auditoría del proceso 6 **Pendiente (Fase E)**; `end_vehicle_driver`; regla de `invalid_date` sin fechas futuras; tabla de decisiones                                                                                                                                                                          | `docs/spec/README.md`, `01-modelo-de-datos.md`, `02-procesos/06-...md`, `03-permisos.md`                       |

Decisiones 122 a 135 en `docs/decisions.md`.

## Estado de las pruebas (Fase A)

- **Chequeos:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (Vitest, 426 pruebas) y `pnpm build` pasan.
- **PGlite** (`src/data/supabase/phase-a.test.ts`, 52 casos): la matriz de las tablas, la vista y las funciones nuevas por rol y operación; cuentas reservadas e inactivas sin nada; `anon` sin acceso; jerarquía sin ciclos; `profile_id` solo con `users.manage`; los cinco errores del proceso 6; cierre el día anterior; dos vehículos por piloto; exclusión aun para el dueño de la base; `end_vehicle_driver`; cascada al borrar el vehículo; relleno de `model_id` (pares que solo difieren en mayúsculas o espacios dan un modelo) y las dos migraciones corridas dos veces. `roles.test.ts` compara `expected-capabilities.json` con las migraciones y `permissions.ts`; `schema.test.ts` está actualizado.
- **Vitest:** `data/mock/mock-phase-a.test.ts` (criterios del proceso 6, empleados, catálogos, traslado, datos de ejemplo), `features/phase-a-ui.test.tsx` (Pilotos, Empleados, Catálogos, Trasladar), `domain/employees.test.ts`.
  - `tests/node/security-check-script.test.ts` corre `security-check.mjs --self-check` sin red y revisa su código: ningún valor llamado `URL` y ninguna fecha UTC.
  - `tests/node/sv-date.test.ts` comprueba la fecha de El Salvador a horas fijas.
- **Playwright** (`pnpm e2e`): pasan 50 y se omiten 3 (las capturas de `/diseno`). En `e2e/phase-a.spec.ts`: `EMP-01`, `CAT-01`, `PIL-01`, `PIL-02`, `PIL-03`, sin desplazamiento horizontal a 360, 768 y 1280 px y contraste 4.5:1 en las pantallas nuevas.
- **TSGDEV:** `pnpm security:check` pasó completo. Corre un caso por celda de la Fase A para Admin, Jefatura, Operario, anon, piloto e inactivo, sobre objetos temporales.
  - La limpieza lleva la cuenta exacta: creados, borrados por los casos y borrados en la limpieza.
  - La tabla de estado compara al inicio y al final los conteos de `fleets`, `employees`, `vehicle_models`, `vehicles`, `vehicle_drivers`, `maintenances`, `parts`, `storage_deletions` y los archivos del bucket.
- **`docs/features.md`:** `EMP-01`, `CAT-01`, `PIL-01`, `PIL-02`, `PIL-03` y `PIL-04` en **Hecho**; la corrida en TSGDEV es la evidencia de `PIL-04` y está agregada a la de `EMP-01`, `CAT-01`, `PIL-01` y `PIL-02`. `PIL-05` (auditoría) sigue **Pendiente (Fase E)**.

## Arreglos de la prueba de seguridad durante el cierre

- `const URL` tapaba la clase global `URL` y el script fallaba al arrancar (`bbf907b`); el mensaje inicial seguía imprimiendo la clase (`993da95`).
- "Hoy" se calculaba en UTC; después de las 18:00 de El Salvador, `complete_maintenance` respondía `completed_on_in_future`. Las fechas ahora salen de `supabase/tests/sv-date.mjs` (`993da95`).
- La limpieza informaba "0 fila(s)", que eran las filas que quedaban y no las borradas. Ahora cuenta exactamente y marca FALLA con los identificadores (`2fe4764`).
- El Admin volvió a comprobar `set_primary_vehicle_photo` y `complete_maintenance` con el odómetro; se habían quitado por error en `03ed023` (`2fe4764`).
- `pnpm security:check --self-check` valida la configuración y `expected-capabilities.json` sin red (`7f6aa28`).

## Para la Fase B

- Antes de escribir migraciones, pide `pnpm supabase migration list --remote`: toda migración que exista en el disco puede estar aplicada y nunca se edita.
- El dry-run y el `db push` los corre el usuario, solo cuando la fase está escrita. Cada lista de comandos empieza con `migration list --remote` y recuerda revisar que el dry-run liste exactamente lo esperado.

# Traspaso anterior: rediseño v2 y fase 3 (roles y permisos)

Estado al terminar la **Fase 3 (roles y permisos)**. El código, las pruebas y la documentación están en `main`. **La migración nueva todavía no está aplicada en TSGDEV**: no se ejecutó nada contra la base ni se hizo `db push`. Los pasos que siguen los corre el usuario (ver "Comandos pendientes").

La app sigue con los datos de ejemplo (`VITE_DATA_MODE=mock`, por defecto). El login puede ser el de ejemplo (`VITE_AUTH_MODE=mock`, por defecto) o el real de Supabase (`VITE_AUTH_MODE=supabase`). Conectar flotas, vehículos y archivos a Supabase queda para la fase siguiente.

## Fase 3: qué se hizo

| Área                | Cambio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Archivos principales                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migración           | Roles `manager` y `operator`; matriz `role_capabilities`; `has_capability`, `my_capabilities` y `assert_capability`; una política por operación según la capacidad; permisos de columna en fotos y adjuntos; rutas de archivo que deben existir, estar en su carpeta y no estar en la cola; disparador `vehicles_guard_update`; odómetro acotado con `private.bump_vehicle_odometer`; Storage y cola por capacidad; `list_users`, `assign_role`, `set_user_active` y la auditoría `role_changes` | `supabase/migrations/20261125120000_roles_capabilities.sql`                                                                                          |
| Dominio             | Roles, capacidades y la matriz como funciones puras (`can`, `capabilitiesFor`, `accessDeniedReason`)                                                                                                                                                                                                                                                                                                                                                                                             | `src/domain/enums.ts`, `src/domain/permissions.ts`                                                                                                   |
| Sesión              | Login real con Supabase Auth (perfil propio y `my_capabilities()`), cuentas de ejemplo con `demo1234` sin acceso comodín, acceso denegado en el mismo login, fin de sesión anunciado y vuelta a la ruta pedida                                                                                                                                                                                                                                                                                   | `src/data/supabase/client.ts`, `supabase-auth-service.ts`, `src/data/mock/mock-auth-service.ts`, `mock-users.ts`, `RequireAuth.tsx`, `LoginPage.tsx` |
| Capa de ejemplo     | `withPermissions` aplica la matriz del usuario conectado a cada método de cada repositorio                                                                                                                                                                                                                                                                                                                                                                                                       | `src/data/permissions-guard.ts`, `src/data/services.ts`                                                                                              |
| Pantallas           | Botones ocultos según la capacidad (`useCan`); "No tienes permiso para ver esta pantalla" (`RequireCapability`); enlace y pantalla **Usuarios** solo para el Admin                                                                                                                                                                                                                                                                                                                               | `src/hooks/useAuth.ts`, `src/components/layout/RequireCapability.tsx`, `src/features/users/*`                                                        |
| Prueba de seguridad | Cinco cuentas con comprobación previa; un caso por celda de la matriz para Jefatura y Operario; intentos del Operario de saltarse `files.delete`; ida y vuelta de `assign_role` restaurada en `finally`                                                                                                                                                                                                                                                                                          | `supabase/tests/security-check.mjs`                                                                                                                  |

## Decisiones (Fase 3)

- **Aprobadas:** marcar la foto principal cuenta como editar (`files.upload`); cambiar el tipo de un adjunto es `parts.edit`; `driver` y `observer` no se asignan desde la app.
- **Ajustes pedidos antes de la migración:**
  - Permisos de columna en fotos y adjuntos.
  - Rutas de la tarjeta y la placa solo dentro de su vehículo y con el objeto ya subido.
  - Ninguna ruta entra a la cola sin un borrado o reemplazo legítimo.
  - El odómetro se deja pasar mirando el rol que ejecuta la sentencia (`current_user`), sin variables de sesión.
  - `assign_role` en la prueba de seguridad se restaura en `finally`.
- **Tomadas durante la implementación:**
  - El valor antiguo `operations` sigue siendo válido en el `CHECK`, como rol reservado, para que el `db push` no falle si algún perfil lo tiene.
  - Sobrescribir o mover un objeto de Storage exige `files.delete`, porque destruye su contenido.
  - Una fila de la cola solo se borra cuando su objeto ya no existe.
  - `supabase-js` se carga como fragmento aparte, solo con el login real.

Detalle en `docs/decisions.md` (110 a 121), la matriz y las políticas en `docs/data-model.md`, y las reglas en `CLAUDE.md` ("Roles y permisos").

## Estado de las pruebas

- **Chequeos:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (319 pruebas) y `pnpm build` pasan.
- **Playwright** (`pnpm e2e`, Chromium real): pasan 43 y se omiten 3 (las capturas de `/diseno`, que necesitan `E2E_BASE_URL` con `pnpm dev`). Nuevas: `ACC-01`, `ACC-02`, `ACC-03`, `ROL-01` y `USR-01`.
- **PGlite** (`src/data/supabase/roles.test.ts`, 49 casos):
  - toda la matriz por rol y operación;
  - el Operario no puede cambiar `storage_path`, apuntar la tarjeta a un archivo de otro vehículo, borrar con eso un archivo ajeno ni escribir en la cola;
  - recibe `42501` al cambiar `mileage_km` y sube el odómetro al completar;
  - reemplazar la tarjeta funciona y deja el archivo viejo listo para borrarse;
  - límites de `assign_role` y `set_user_active` (roles inválidos, último Admin, auditoría);
  - la matriz de la base coincide con la del dominio.
- **Vitest:**
  - `permissions.test.ts`;
  - `permissions-guard.test.ts`;
  - `supabase-auth-service.test.ts` (cliente simulado);
  - `permissions-ui.test.tsx`;
  - `UsersPage.test.tsx`;
  - las pruebas de autenticación de ejemplo.
- **`docs/features.md`:** `ROL-01` en **Hecho**. `ACC-01`, `ACC-02`, `ACC-03`, `ROL-02` y `USR-01` quedan en **Parcial**: funcionan en modo demostración y en PGlite, pero falta probarlas contra TSGDEV después del `db push`.

## Comandos pendientes de la Fase 3 (si TSGDEV todavía no tiene `20261125120000_roles_capabilities`)

Todo comando de Supabase lleva `--remote`. Nunca Docker. **El `db push` necesita tu confirmación.**

1. `pnpm supabase db push --dry-run --remote`: debe listar solo `20261125120000_roles_capabilities.sql`.
2. `pnpm supabase db push --remote`.
3. `pnpm db:types`.
4. En el SQL Editor, dar rol a las dos cuentas de prueba (SQL en `docs/supabase-setup.md`, "Cuentas de prueba"):
   - `jefatura.prueba@simov.io` → `manager` activo;
   - `operario.prueba@simov.io` → `operator` activo.
5. Agregar `TEST_MANAGER_EMAIL`, `TEST_MANAGER_PASSWORD`, `TEST_OPERATOR_EMAIL` y `TEST_OPERATOR_PASSWORD` a `supabase/tests/.env.security`.
6. `pnpm security:check`.

Después, para probar el login real: `VITE_AUTH_MODE=supabase` en `apps/web/.env.local` y `pnpm dev`.

## Fases anteriores (resumen)

- **Fase 1 (composición v2):**
  - fondo `#F7F8FA`, logo de 148 px y tarjeta de usuario;
  - panel de flotas con resumen;
  - lista con chips y miniaturas;
  - ficha con aviso de vencido, galería y "Editar datos" en una ventana.

  Decisiones 88 a 98.

- **Fase 2 (animaciones):**
  - tokens de movimiento y movimiento reducido;
  - ventanas con un solo camino de cierre;
  - esqueletos tras 150 ms, avisos de 4 s y contador;
  - entrada de páginas solo por pathname;
  - verificaciones de contraste, foco, movimiento reducido y CLS en Playwright.

  Decisiones 99 a 109. Causa de las pruebas lentas en la decisión 108.

## Cómo verlo (actualizado con la Fase A)

```bash
pnpm dev
```

Abre http://localhost:5173. El login muestra las cuentas de ejemplo (contraseña `demo1234`):

- `admin@demo.segovia`: todo, incluido **Usuarios** en el menú (cambiar rol, activar y desactivar; intenta desactivarte para ver la protección del último Admin).
- `jefatura@demo.segovia`: vehículos y borrados, sin flotas, usuarios ni "Restablecer datos de ejemplo".
- `operario@demo.segovia`: sube y reemplaza archivos, crea y edita repuestos y mantenimientos, completa; no ve botones de borrar ni "Editar datos". Prueba también entrar a `/usuarios`.
- `piloto@demo.segovia` e `inactivo@demo.segovia`: acceso denegado en el mismo login.
- Cualquier otra combinación: "Correo o contraseña incorrectos".
- Con la sesión abierta en dos pestañas, cierra sesión en una: la otra vuelve al login con "Tu sesión terminó".

Fase A:

- **Empleados** (menú Administración): lista con rol, jefe, estado y cuenta; filtro por rol. Abre "Diego Ficticio Aguilar": el selector de jefe no ofrece a Elena ni a Fernando (dependen de él). Con `admin` aparece la tarjeta "Cuenta de acceso"; con `jefatura`, no. Intenta eliminar a un piloto: ofrece desactivarlo.
- **Catálogos**: cuatro pestañas; agrega "isuzu / npr" para ver el duplicado; intenta borrar un modelo con vehículos; desactiva un tipo de mantenimiento.
- **Ficha del vehículo → Pilotos** (F1-001): piloto actual, historial, Asignar piloto (no acepta fechas futuras) y Terminar asignación. Con `operario` no hay botones.
- **Lista de vehículos**: filtro "Modelo", casillas y "Trasladar a otra flota".
