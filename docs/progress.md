# Avance de la ejecución completa

Registro para retomar el trabajo en una sesión nueva: léelo junto con `docs/handoff.md`. Cada paso termina con lint, typecheck, test (incluye PGlite e invariantes), build, `pnpm security:check --self-check`, `pnpm test:supabase --self-check`, Playwright en verde y push a `main`.

Nada de lo que aquí aparece se aplicó en TSGDEV: las migraciones, `security:check` y `test:supabase` los corre la persona (ver `docs/ejecucion-final.md` al final).

| Paso | Contenido                                                                             | Estado                                       |
| ---- | ------------------------------------------------------------------------------------- | -------------------------------------------- |
| 0    | Invariantes de seguridad (PGlite), `allowed-functions.json`, `pnpm security:summary`  | Hecho                                        |
| 1    | Conexión de flota y mantenimiento a Supabase, migración `storage_rollback_own_upload` | Hecho (sin aplicar en TSGDEV)                |
| 2    | Fase B: catálogo de repuestos, proveedores, sucursales y vendedores                   | Hecho (sin aplicar en TSGDEV)                |
| 3    | Fase C: compras e inventario                                                          | Hecho (sin aplicar en TSGDEV)                |
| 4    | Fase D: diagnósticos y órdenes de trabajo                                             | En curso: base hecha (sin aplicar en TSGDEV) |
| 5    | Fase E: mantenimiento conectado, baja de vehículos y auditoría                        | Pendiente                                    |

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

## Paso 3: Fase C (cierre parcial)

Hecho y en `main`:

- Migraciones `20261127140000_purchasing` y `20261127150000_inventory_core`; `20261128900000_drop_legacy_parts` ampliada con `purchase_order_files`.
- Capacidades `purchases.*` e `inventory.adjust` en las tres listas; `receive_purchase_order`, `adjust_inventory` y `private.purchase_order_is_draft` en `allowed-functions.json`.
- Capa de ejemplo (`mock-purchase-repository.ts`: compras e inventario) y adaptadores (`supabase-purchase-repository.ts`), traductor con los códigos nuevos, permisos en `permissions-guard.ts`.
- Seed: `src/data/seed-purchases.ts` y `supabase/seed.sql` (6 órdenes en todos los estados, entradas por compras recibidas y ajustes; autor el primer Admin).
- Pruebas: PGlite `phase-c.test.ts` (20 casos), contrato `contract-phase-c.ts`, casos de la fase C en `security-check-phases.mjs` y limpieza de órdenes en `contract-runner.mjs`.

### Paso 3 cerrado

- Pantallas `/compras`, `/compras/nueva`, `/compras/:id` (renglones, archivos, Enviar, Recibir con factura, Anular, Eliminar), `/inventario` e `/inventario/:partId` (libro y Ajustar); menú Almacén completo; Existencia y "Solo bajo el mínimo" en el catálogo.
- Playwright `e2e/phase-c.spec.ts` (COM-01, COM-02, INV-01, INV-02, sin desplazamiento horizontal).

## Paso 4: Fase D (hecho, sin aplicar en TSGDEV)

- Migraciones `20261127160000_diagnoses`, `20261127170000_work_orders`, `20261127180000_work_inventory_and_closing` y `20261127190000_phase_d_review` (revisión de la persona: rechazo con motivo de 5 caracteres, comprador determinista con nota). La Fase D no agrega tablas de archivos: `drop_legacy_parts` no cambia.
- Capacidades `diagnoses.*` y `workorders.*` en las tres listas; `approve_diagnosis`, `close_work_order`, `private.diagnosis_is_open` y `private.work_order_is_editable` en `allowed-functions.json`.
- Traductor y mensajes en español: `diagnosis_not_open`, `diagnosis_without_items`, `invalid_mechanic`, `reject_reason_required`, `diagnosis_not_editable`, `order_not_open`, `invalid_mileage`, `insufficient_stock` (lista en `detail`).
- Capa de ejemplo (`mock-workshop-repository.ts`), adaptadores (`supabase-workshop-repository.ts`), `permissions-guard.ts`, seed (`seed-workshop.ts` y bloque de la Fase D en `supabase/seed.sql`).
- Pantallas `/diagnosticos`, `/diagnosticos/nuevo`, `/diagnosticos/:id`, `/ordenes-de-trabajo`, `/ordenes-de-trabajo/nueva`, `/ordenes-de-trabajo/:id`; menú Taller; pestañas Órdenes de trabajo e Historial de repuestos y botón "Registrar diagnóstico" en la ficha.
- Pruebas: PGlite `phase-d.test.ts` (20 casos), contrato `contract-phase-d.ts` (7), `features/phase-d-ui.test.tsx` (5), Playwright `e2e/phase-d.spec.ts` (DIA-01, DIA-02, OT-01, OT-02, sin desplazamiento horizontal), casos de la fase D en `security-check-phases.mjs` y limpieza en `contract-runner.mjs`.
- Docs: `features.md` (DIA-01, DIA-02, OT-01, OT-02 en Parcial), `acceptance-supabase.md` (Fase D), decisiones 175 a 183.

## Paso 5: Fase E (hecho, sin aplicar en TSGDEV)

- Migraciones `20261127200000_maintenance_types_link` (`maintenances.maintenance_type_id`, `maintenance_type_parts`, `private.buy_shortages`, `create_work_order_for_maintenance`, `complete_maintenance` conserva el tipo), `20261127210000_audit_log` (`audit_log` de solo agregar, `private.audit_row` y sus triggers, capacidad `audit.read`) y `20261127220000_vehicle_retention` (claves `restrict`, `vehicle_has_history`, vehículo fuera de servicio sin órdenes nuevas, `delete_demo_vehicles` sin historial).
- `audit.read` en las tres listas; `create_work_order_for_maintenance` en `allowed-functions.json`.
- Capa de ejemplo (`mock-audit.ts`: auditoría por comparación de tablas y repuestos sugeridos; `createForMaintenance`; retención) y adaptadores (`SupabaseMaintenanceTypePartRepository`, `SupabaseAuditRepository`, `createForMaintenance`); errores `maintenance_already_has_order` y `vehicle_has_history`.
- Pantallas: repuestos sugeridos en Catálogos, tipo al programar, "Crear orden de trabajo" en Mantenimientos, baja con "Marcar como fuera de servicio", `/auditoria`, dos resúmenes nuevos en `/flotas`.
- Pruebas: PGlite `phase-e.test.ts` (13), contrato `contract-phase-e.ts` (3), `features/phase-e-ui.test.tsx` (4), Playwright `e2e/phase-e.spec.ts` (MAN-06, MAN-07, VEH-10, AUD-01, DASH-01, sin desplazamiento horizontal), casos de la fase E en `security-check-phases.mjs`.
- Docs: `features.md` (MAN-06, MAN-07, VEH-10, AUD-01, DASH-01 y PIL-05 en Parcial), `acceptance-supabase.md` (Fase E), decisiones 184 a 192.

## Entrega final

`docs/ejecucion-final.md`: migraciones pendientes por fase con sus comandos, consultas de verificación, recarga del seed, aceptación por rol y decisiones autónomas. Nada se aplicó en TSGDEV.

## Cierre: TSGDEV con todo aplicado (2026-11-28)

- La persona aplicó las 14 migraciones juntas: TSGDEV tiene las 20 del repositorio, hasta `20261128900000`.
- La primera corrida de `pnpm security:check` se interrumpió en el Admin por la detección con HEAD (decisión 193); no corrieron las secciones de los demás roles.
- Corregido: detección con GET y N/A, secciones aisladas con `section-runner.mjs`, casos que faltaban de las fases B a E y convención de versiones desde `20261129000000` (decisiones 193 a 197).
- Pendiente de la persona: `git pull` y `pnpm security:check` completo, que es el control de cierre; después `pnpm test:supabase`.
- Segunda corrida de `security:check` (809 de 823, 1 n/a): todas las secciones de roles completas; 14 fallas de la limpieza (vehículos antes que sus documentos). Corregido con el orden único de `cleanup-plan.mjs`, el reintento, el bloque SQL y el freno ante restos anteriores (decisiones 198 y 199). La persona limpió TSGDEV a mano.
- Pendiente de la persona: `git pull` y una corrida completa en verde con la tabla de estado en OK; después `pnpm test:supabase` y la aceptación manual.
- **Control de cierre en verde (2026-11-28):** `pnpm security:check` contra TSGDEV, 824 de 824 comprobaciones (1 n/a: tablas legacy borradas), las seis secciones de roles y las cuatro fases completas, limpieza sin restos y tabla de estado en OK. En `docs/features.md`, ROL-02 y CON-02 pasan a Hecho; el resto de las filas de las fases A a E sigue en Parcial con el motivo exacto: `pnpm test:supabase` y, para los flujos que dejan rastro permanente, la aceptación manual.
- TSGDEV todavía no tiene los datos de ejemplo de las fases B a E (repuestos, proveedores, compras, diagnósticos y órdenes en 0): falta recargar el seed (`docs/ejecucion-final.md`, sección 4), que conviene antes de la aceptación manual.
- `pnpm test:supabase` en TSGDEV: 8 de 48 fallaron (limpieza y tabla de estado en OK). Corregido (decisiones 201 a 205): el tipo de archivo al subir, el motivo del rechazo, el código del mecánico inexistente y `audit.list` sin permiso. Queda una decisión de la persona: validar el motivo en la base con `reject_diagnosis` (decisión 202).
- Pendiente de la persona: `git pull`, otra corrida de `pnpm test:supabase` y la aceptación manual (incluidos los cinco casos paso a paso).
- **`pnpm test:supabase` en verde (2026-11-29):** 69 de 69 comprobaciones contra TSGDEV. En `docs/features.md` pasan a Hecho EMP-01, CAT-01, PIL-01 a PIL-04, REP-04 a REP-06, PRV-01, PRV-02 y CON-03. Siguen en Parcial, solo por la aceptación manual: PIL-05, CON-01, COM-01, COM-02, INV-01, INV-02, DIA-01, DIA-02, OT-01, OT-02, MAN-06, MAN-07, VEH-10, AUD-01 y DASH-01; y ACC-01 a ACC-03 y USR-01, por la prueba con la app contra TSGDEV.
- **Migración nueva `20261129000000_reject_diagnosis`** (decisión 208), escrita y **sin aplicar** en TSGDEV: el motivo del rechazo lo valida la base. Pendiente de la persona: aplicarla y repetir `pnpm security:check` y `pnpm test:supabase`.

## 2026-11-30: repuestos compatibles, panel de flotas y pestañas de la ficha

- **VEH-11, pestaña Compatibles** (`?pestana=compatibles`): `PartRepository.listCompatibleForVehicle` y `addCompatibilityBatch` en las dos capas, regla pura en `src/domain/compatibility.ts`, pantalla `features/parts/CompatiblePartsTab.tsx` y ventana `AddCompatiblePartsModal.tsx`. Sin migración (decisión 209).
- **Panel de `/flotas`:** una cuadrícula de seis tarjetas iguales (`FleetDashboard`); las cifras del panel y los filtros de Inventario y Órdenes usan las mismas funciones. Inventario muestra la cantidad sugerida.
- **Pestañas de la ficha:** rótulos cortos con nombre completo, desplazamiento sin barra visible, degradado y flechas para el ratón.
- **Datos de ejemplo:** 12 a 20 compatibles por modelo, 6 repuestos bajo el mínimo (2 sin existencia), 3 vehículos en taller; `supabase/seed.sql` regenerado.
- **Pruebas:** `domain/compatibility.test.ts`, contrato `contract-compatible.ts` (5 casos), `features/veh-11-ui.test.tsx`, Playwright `e2e/veh-11.spec.ts` (capturas de `/flotas` a seis anchos, cajas sin superposición, pestañas con táctil, ratón y teclado).
- Pendiente de la persona: `git pull`, recargar el seed si quiere los datos nuevos en TSGDEV, `pnpm test:supabase` (incluye los casos nuevos) y la aceptación "Repuestos compatibles". Nada se ejecutó contra TSGDEV.
