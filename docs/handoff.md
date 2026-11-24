# Traspaso: rediseño v2 y fase 3 (roles y permisos)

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

## Comandos pendientes (los corre el usuario, en este orden)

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

## Cómo verlo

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
