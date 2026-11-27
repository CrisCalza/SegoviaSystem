# Avance de la ejecución completa

Registro para retomar el trabajo en una sesión nueva: léelo junto con `docs/handoff.md`. Cada paso termina con lint, typecheck, test (incluye PGlite e invariantes), build, `pnpm security:check --self-check`, `pnpm test:supabase --self-check`, Playwright en verde y push a `main`.

Nada de lo que aquí aparece se aplicó en TSGDEV: las migraciones, `security:check` y `test:supabase` los corre la persona (ver `docs/ejecucion-final.md` al final).

| Paso | Contenido | Estado |
| --- | --- | --- |
| 0 | Invariantes de seguridad (PGlite), `allowed-functions.json`, `pnpm security:summary` | Hecho |
| 1 | Conexión de flota y mantenimiento a Supabase, migración `storage_rollback_own_upload` | Pendiente |
| 2 | Fase B: catálogo de repuestos, proveedores, sucursales y vendedores | Pendiente |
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
