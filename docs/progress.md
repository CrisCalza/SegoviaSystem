# Avance de la ejecución completa

Registro para retomar el trabajo en una sesión nueva: léelo junto con `docs/handoff.md`. Cada paso termina con lint, typecheck, test (incluye PGlite e invariantes), build, `pnpm security:check --self-check`, `pnpm test:supabase --self-check`, Playwright en verde y push a `main`.

Nada de lo que aquí aparece se aplicó en TSGDEV: las migraciones, `security:check` y `test:supabase` los corre la persona (ver `docs/ejecucion-final.md` al final).

| Paso | Contenido | Estado |
| --- | --- | --- |
| 0 | Invariantes de seguridad (PGlite), `allowed-functions.json`, `pnpm security:summary` | Hecho |
| 1 | Conexión de flota y mantenimiento a Supabase, migración `storage_rollback_own_upload` | Hecho (sin aplicar en TSGDEV) |
| 2 | Fase B: catálogo de repuestos, proveedores, sucursales y vendedores | Hecho (sin aplicar en TSGDEV) |
| 3 | Fase C: compras e inventario | Pendiente |
| 4 | Fase D: diagnósticos y órdenes de trabajo | Pendiente |
| 5 | Fase E: mantenimiento conectado, baja de vehículos y auditoría | Pendiente |

## Paso 0: invariantes de seguridad

- `apps/web/src/data/supabase/invariants.test.ts` corre sobre todas las migraciones, con los privilegios por defecto de Supabase (`supabase/tests/supabase-default-privileges.sql`), y exige:
  - RLS en toda tabla de `public` y `private`;
  - toda vista con `security_invoker`;
  - `anon` y `PUBLIC` sin privilegios de tabla, columna, secuencia ni función;
  - toda función con `search_path` fijo; las security definer no las ejecutan `anon` ni `PUBLIC`;
  - las funciones que `authenticated` puede ejecutar son exactamente las de `supabase/tests/allowed-functions.json` (cada fase lo actualiza a propósito);
  - nadie tiene update, delete ni truncate sobre las tablas de solo agregar (`inventory_movements`, `audit_log`), ni política que lo permita.
- La cobertura de `storage_path` por la función de archivos referenciados entra con su migración en el paso 1.
- `pnpm security:summary` (`apps/web/scripts/security-summary.mjs`) aplica las migraciones una por una en PGlite y escribe `docs/security-review.md` con, por migración, RLS, permisos, funciones, políticas y capacidades. `tests/node/security-summary.test.ts` falla si el archivo quedó desactualizado.
- Los stubs de Supabase para PGlite pasaron a `supabase/tests/supabase-stubs.sql`, compartidos por Vitest y el resumen.

## Paso 1: conexión de flota y mantenimiento a Supabase

- Migración `20261127120000_storage_rollback_own_upload` (sin aplicar). PGlite: `storage-rollback.test.ts`; `security-check.mjs`: `checkOwnUploadRollback`.
- Adaptadores en `apps/web/src/data/supabase`, traductor de errores, URLs firmadas, vaciado de la cola, sesión expirada, configuración con mensaje por variable.
- Contrato de repositorios: `apps/web/src/data/contract` (25 casos, en el CI contra la capa de ejemplo) y `pnpm test:supabase` (`supabase/tests/contract-runner.mjs`).
- Docs: `docs/deploy.md`, `docs/acceptance-supabase.md`, decisiones 140 a 155, Fase F eliminada de `docs/spec/06`.
- Pendiente de la persona: aplicar la migración, `pnpm security:check`, `pnpm test:supabase` y la aceptación manual.

## Paso 2: Fase B

- Migraciones: `20261127130000_parts_and_suppliers` y `20261128900000_drop_legacy_parts` (la última de la corrida; se amplía en cada fase con sus tablas de archivos).
- Capacidad `suppliers.manage` en `role_capabilities`, `permissions.ts` y `expected-capabilities.json`; `move_salesperson` en `allowed-functions.json`.
- Capa de ejemplo (`mock-part-repository.ts`, `mock-supplier-repository.ts`), adaptadores (`supabase-part-repository.ts`, `supabase-supplier-repository.ts`), traductor con los códigos nuevos.
- Pantallas `/repuestos` y `/proveedores` (con Trasladar e historial), menú Almacén; la pestaña Repuestos salió de la ficha.
- Seed: `src/data/seed-parts.ts` y `supabase/seed.sql`.
- Pruebas: PGlite `phase-b.test.ts`; contrato `contract-phase-b.ts`; `features/phase-b-ui.test.tsx`; Playwright `e2e/phase-b.spec.ts`; `security-check-phases.mjs` (fase B).
- Pendiente de la persona: aplicar el grupo B, `pnpm db:types`, `pnpm security:check`, `pnpm test:supabase`.
