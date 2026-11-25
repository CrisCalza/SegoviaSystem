# Traspaso: Fase A de la especificación (empleados, catálogos y pilotos)

Estado al terminar la **Fase A** de `docs/spec/` (migraciones 1 y 2 de `05-plan-de-migracion.md`, proceso 6). El código, las pruebas y la documentación están en `main`. **No se ejecutó nada contra TSGDEV ni se hizo `db push`**: los pasos los corre el usuario (ver "Comandos pendientes"). La web sigue en modo de ejemplo.

> **Capacidades en TSGDEV (aclaración posterior):** `role_capabilities` en TSGDEV ya tiene 17 capacidades el Admin, 14 la Jefatura y 6 el Operario, es decir, también `catalogs.manage` y `employees.manage`. Esas dos **no** están en la migración de roles (`20261125120000_roles_capabilities.sql`, que solo tiene las 15 originales): las agrega la migración 1 de la Fase A (`20261125140000_catalogs_and_people.sql`), y lo hace con `on conflict do nothing`, así que volver a correrla no las duplica. Que TSGDEV ya las tenga indica que esa migración 1 ya está aplicada; confírmalo con `pnpm supabase migration list --remote`. La lista esperada vive ahora en `supabase/tests/expected-capabilities.json` (decisión 136).

> Aviso: durante esta fase, `apps/web/src/types/database.ts` apareció modificado en el disco con las tablas de la migración 1 (no las de la 2), sin que se ejecutara `db:types` en esta sesión. No se incluyó en ningún commit. Revisa con `pnpm supabase migration list --remote` qué migraciones tiene TSGDEV antes del `db push`.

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

- **Chequeos:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (Vitest, 411 pruebas al cerrar el bloque de código) y `pnpm build` pasan.
- **PGlite** (`src/data/supabase/phase-a.test.ts`, 52 casos): la matriz de las tablas, la vista y las funciones nuevas por rol y operación; cuentas reservadas e inactivas sin nada; `anon` sin acceso; jerarquía sin ciclos; `profile_id` solo con `users.manage`; los cinco errores del proceso 6; cierre el día anterior; dos vehículos por piloto; exclusión aun para el dueño de la base; `end_vehicle_driver`; cascada al borrar el vehículo; relleno de `model_id` (pares que solo difieren en mayúsculas o espacios dan un modelo) y las dos migraciones corridas dos veces. `roles.test.ts` y `schema.test.ts` actualizados (17 capacidades, 37 filas en la matriz, tablas y funciones nuevas).
- **Vitest:** `data/mock/mock-phase-a.test.ts` (criterios del proceso 6, empleados, catálogos, traslado, datos de ejemplo), `features/phase-a-ui.test.tsx` (Pilotos, Empleados, Catálogos, Trasladar), `domain/employees.test.ts`.
- **Playwright** (`pnpm e2e`): pasan 50 y se omiten 3 (las capturas de `/diseno`). Nuevas en `e2e/phase-a.spec.ts`: `EMP-01`, `CAT-01`, `PIL-01`, `PIL-02`, `PIL-03`, sin desplazamiento horizontal a 360, 768 y 1280 px y contraste 4.5:1 en las pantallas nuevas.
- **`docs/features.md`:** `EMP-01`, `CAT-01`, `PIL-01`, `PIL-02` y `PIL-03` en **Hecho** (modo de ejemplo y PGlite); `PIL-04` **Parcial** hasta el `db push` y `pnpm security:check`; `PIL-05` (auditoría) **Pendiente (Fase E)**.

## Comandos pendientes (los corre el usuario, en este orden)

Todo comando de Supabase lleva `--remote`. Nunca Docker. El dry-run y el push los corres tú, ahora que el código está terminado.

Estado confirmado en TSGDEV: aplicadas hasta `20261125140000_catalogs_and_people` (la migración 1 entró con el `db push` de la de roles); falta `20261125140100_vehicles_model_and_drivers`.

1. `pnpm supabase migration list --remote`: la única pendiente debe ser `20261125140100`.
2. En el SQL Editor, cada consulta de `supabase/tests/phase-a-migration1-check.sql` por separado; compáralas con `docs/phase-a-migration1-check.md` (o pégalas para compararlas). Si algo difiere, se corrige primero con una migración nueva entre `20261125140000` y `20261125140100`.
3. En el SQL Editor, la consulta de solo lectura de `docs/spec/05-plan-de-migracion.md` (`vehiculos_reales` debe ser 0).
4. `pnpm supabase db push --dry-run --remote`: **revisa que liste exactamente** `20261125140100_vehicles_model_and_drivers.sql` y nada más.
5. `pnpm supabase db push --remote`.
6. `pnpm db:types`.
7. Recargar los datos de ejemplo: `docs/supabase-setup.md`, "Recargar los datos de ejemplo después de la Fase A".
8. `git pull origin main` y `git log -1 --format="%h %s" -- supabase/tests/security-check.mjs` (debe ser `cb92de2` o posterior); después `pnpm security:check`. La comprobación previa funciona con la migración 1, pero todo lo demás necesita la 2: no la corras antes del paso 5.
9. `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build` con el `database.ts` nuevo, y commit de `apps/web/src/types/database.ts`.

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
