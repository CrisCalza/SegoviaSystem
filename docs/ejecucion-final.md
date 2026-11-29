# Entrega final de la ejecución completa

> **Actualización (2026-11-28):** TSGDEV ya tiene las 20 migraciones, hasta `20261128900000`, aplicadas juntas en un solo push. La primera corrida de `pnpm security:check` se interrumpió por un error del script (decisión 193), corregido en `main`. Lo que queda es el control de cierre: `pnpm security:check` completo, sin secciones incompletas (decisión 197). Las secciones 1 y 2 de abajo quedan como registro.

> **Aviso: no se aplicó nada en TSGDEV.** Ni migraciones, ni `db push`, ni dry-run, ni `security:check`, ni `test:supabase`, ni consultas. Todo lo de abajo lo corres tú, en este orden. En TSGDEV solo están aplicadas las ocho migraciones hasta `20261125140100_vehicles_model_and_drivers`. Nunca Docker: todo comando de Supabase lleva `--remote`.

Todo el código, las pruebas y la documentación están en `main`, con lint, typecheck, test (Vitest con PGlite e invariantes), build, `pnpm security:check --self-check`, `pnpm test:supabase --self-check` y Playwright en verde. El estado de cada paso está en `docs/progress.md` y el traspaso en `docs/handoff.md`.

## 0. Migración pendiente después del cierre (2026-11-29)

`20261129000000_reject_diagnosis` (decisión 208): el rechazo de un diagnóstico pasa a la función `reject_diagnosis` y la base valida el motivo. Es la única pendiente; TSGDEV tiene las otras 20.

```bash
pnpm supabase migration list --remote
pnpm supabase db push --dry-run --remote   # debe listar solo 20261129000000_reject_diagnosis.sql
pnpm supabase db push --remote
pnpm db:types
pnpm security:check
pnpm test:supabase
```

Consulta de verificación (solo lectura):

```sql
select has_function_privilege('authenticated', 'public.reject_diagnosis(uuid, text)', 'execute') as authenticated,
       has_function_privilege('anon', 'public.reject_diagnosis(uuid, text)', 'execute') as anon;
-- Esperado: true, false.
```

## 1. Migraciones pendientes, por fase

Son 14 archivos. `db push` aplica todas las pendientes de una vez, en el orden de su fecha; la agrupación sirve para revisarlas y para leer el resultado de los scripts, que detectan qué fases existen.

| Grupo  | Migraciones                                                                                                                            | Qué hace                                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Paso 1 | `20261127120000_storage_rollback_own_upload`                                                                                           | Quien subió un archivo lo puede borrar durante una hora si nada lo referencia                                                               |
| Fase B | `20261127130000_parts_and_suppliers`                                                                                                   | Catálogo de repuestos, proveedores, sucursales, vendedores y su rotación; las tablas viejas pasan a `*_legacy`                              |
| Fase C | `20261127140000_purchasing`, `20261127150000_inventory_core`                                                                           | Órdenes de compra; libro de inventario de solo agregar, `receive_purchase_order` y `adjust_inventory`                                       |
| Fase D | `20261127160000_diagnoses`, `20261127170000_work_orders`, `20261127180000_work_inventory_and_closing`, `20261127190000_phase_d_review` | Diagnósticos, órdenes de trabajo, `approve_diagnosis` y `close_work_order`; tu revisión (rechazo con motivo, comprador automático con nota) |
| Fase E | `20261127200000_maintenance_types_link`, `20261127210000_audit_log`, `20261127220000_vehicle_retention`                                | Tipo y repuestos sugeridos, `create_work_order_for_maintenance`, auditoría de solo agregar, regla de baja de vehículos                      |
| Final  | `20261128900000_drop_legacy_parts`                                                                                                     | Borra `parts_legacy` y `part_attachments_legacy` (la última, por fecha)                                                                     |

## 2. Comandos, en orden

Desde la raíz del repositorio:

```bash
pnpm supabase migration list --remote
```

Debe mostrar aplicadas las ocho hasta `20261125140100` y pendientes las 14 de la tabla. Si ves algo distinto, detente.

```bash
pnpm supabase db push --dry-run --remote
```

Revisa que liste **exactamente** las 14 migraciones de la tabla, en ese orden, y nada más. Si coincide:

```bash
pnpm supabase db push --remote
pnpm db:types
pnpm security:check
pnpm test:supabase
```

- `pnpm db:types` regenera `apps/web/src/types/database.ts`. Súbelo en un commit (`chore: regenerate database types`); la app funciona igual antes y después (decisión 162).
- `pnpm security:check` debe terminar sin FALLA ni GRAVE, con las fases B, C, D y E detectadas. Deja filas en `audit_log` por sus objetos temporales: es lo esperado (decisión 186).
- `pnpm test:supabase` corre el contrato de repositorios contra TSGDEV; los casos que dejarían filas permanentes (recibir, ajustar, aprobar, cerrar) se omiten ahí a propósito (decisiones 172 y 180).

Pégame la salida de los dos scripts: con eso paso las filas Parcial de `docs/features.md` a Hecho.

## 3. Consultas de verificación (solo lectura, SQL Editor)

```sql
-- 3.1 Las 14 migraciones nuevas están registradas.
select version from supabase_migrations.schema_migrations
where version >= '20261127120000' order by version;
-- Esperado: 14 filas, de 20261127120000 a 20261128900000.

-- 3.2 Capacidades por rol.
select role, count(*) from public.role_capabilities group by role order by role;
-- Esperado: fleet_admin 34, manager 30, operator 13 (y nada para los roles reservados).

-- 3.3 RLS en todas las tablas nuevas.
select c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in (
  'parts', 'part_files', 'part_compatibility', 'suppliers', 'supplier_branches', 'salespeople',
  'salesperson_assignments', 'supplier_parts', 'purchase_orders', 'purchase_order_items',
  'purchase_order_files', 'inventory_movements', 'diagnoses', 'diagnosis_items', 'work_orders',
  'work_order_items', 'maintenance_type_parts', 'audit_log')
order by 1;
-- Esperado: 18 filas, todas con relrowsecurity = true.

-- 3.4 Las tablas viejas ya no existen.
select to_regclass('public.parts_legacy') as parts_legacy,
       to_regclass('public.part_attachments_legacy') as attachments_legacy;
-- Esperado: null y null.

-- 3.5 anon no ejecuta ninguna función nueva; authenticated sí.
select p.proname,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in (
  'move_salesperson', 'receive_purchase_order', 'adjust_inventory', 'approve_diagnosis',
  'close_work_order', 'create_work_order_for_maintenance')
order by 1;
-- Esperado: 6 filas, anon = false y authenticated = true en todas.

-- 3.6 Libro de inventario y auditoría de solo agregar.
select tgname from pg_trigger
where tgname in ('inventory_movements_append_only', 'audit_log_append_only') order by 1;
-- Esperado: las dos.
select has_table_privilege('authenticated', 'public.audit_log', 'update') as upd,
       has_table_privilege('authenticated', 'public.audit_log', 'delete') as del,
       has_table_privilege('authenticated', 'public.inventory_movements', 'delete') as mov_del;
-- Esperado: false, false, false.

-- 3.7 Retención de vehículos.
select conname, confdeltype from pg_constraint
where conname in ('purchase_orders_vehicle_id_fkey', 'work_orders_vehicle_id_fkey',
                  'diagnoses_vehicle_id_fkey') order by 1;
-- Esperado: 3 filas con confdeltype = 'r' (restrict).
```

## 4. Recarga del seed

`supabase/seed.sql` es idempotente (uuid fijos y `on conflict do nothing`): cargarlo otra vez no duplica nada y solo agrega lo que falta, ahora con repuestos, proveedores, compras, movimientos, diagnósticos, órdenes de trabajo y repuestos sugeridos.

1. **Solo lectura:** confirma que no hay datos reales y que las flotas son las del seed (consulta 1 de "Reponer los vehículos de ejemplo" en `docs/supabase-setup.md`): `vehiculos_reales` debe ser 0 y las flotas, `…0001` y `…0002`.
2. Comprueba que hay al menos un Admin activo: las compras, los movimientos y las órdenes llevan como autor al primer `fleet_admin` activo; sin él, esos bloques se saltan con un aviso.
   ```sql
   select count(*) from public.profiles where role = 'fleet_admin' and is_active;  -- 1 o más
   ```
3. Abre `supabase/seed.sql`, copia **todo** su contenido en el SQL Editor y ejecútalo (trae su `begin` / `commit`). No uses `db push --include-seed`.
4. **No borres** los vehículos de ejemplo antes: desde la Fase E, un vehículo con historial no se elimina (proceso 7).
5. Comprueba:
   ```sql
   select (select count(*) from public.parts)                  as repuestos,          -- 40
          (select count(*) from public.suppliers)              as proveedores,        -- 3
          (select count(*) from public.purchase_orders)        as compras,            -- 6
          (select count(*) from public.diagnoses)              as diagnosticos,       -- 4
          (select count(*) from public.work_orders)            as ordenes,            -- 4
          (select count(*) from public.maintenance_type_parts) as sugeridos,          -- 5
          (select count(*) from public.inventory_stock where stock < 0) as negativos; -- 0
   ```

Las filas que el seed escribe en el libro de inventario y en la auditoría son permanentes (las dos tablas son de solo agregar).

## 5. Aceptación manual por rol

La lista completa, con casillas por rol, está en `docs/acceptance-supabase.md`: secciones generales y de la Fase C (compras e inventario), la Fase D (diagnósticos y órdenes de trabajo) y la Fase E (mantenimiento con tipo, baja y auditoría). Las filas de recibir, ajustar, aprobar y cerrar quedan para siempre en el libro o en la auditoría: hazlas una sola vez, con objetos de prueba.

Resumen de lo que cada rol debe ver con `VITE_DATA_MODE=supabase`:

| Rol                   | Puede                                                                                                                                                                                                             | No debe poder                                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Admin (`fleet_admin`) | Todo: flotas, usuarios, catálogos, repuestos, proveedores, compras (recibir, anular, borrar), ajustes de inventario, diagnósticos (aprobar, rechazar, borrar), órdenes (crear, cerrar, anular, borrar), Auditoría | Editar o borrar movimientos de inventario o filas de auditoría; eliminar un vehículo con historial                                               |
| Jefatura (`manager`)  | Lo mismo que el Admin salvo flotas, usuarios, vehículos de ejemplo y Auditoría                                                                                                                                    | Ver Auditoría en el menú o entrar a `/auditoria`                                                                                                 |
| Operario (`operator`) | Leer todo; subir archivos; crear y editar repuestos y mantenimientos; crear, editar, enviar y recibir compras; registrar y editar diagnósticos; editar, iniciar y cerrar órdenes de trabajo                       | Borrar nada; anular compras; ajustar inventario; aprobar o rechazar diagnósticos; crear, anular o borrar órdenes; repuestos sugeridos; Auditoría |
| Piloto, inactivo      | Nada: acceso denegado en el mismo login                                                                                                                                                                           | Entrar a la web                                                                                                                                  |

## 6. Decisiones autónomas

Detalle en `docs/decisions.md`. Las que tomé sin tu aprobación previa:

| N.º | Decisión                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------- |
| 150 | Pestaña Repuestos en modo Supabase                                                                                         |
| 151 | Fecha de realización en la capa de ejemplo                                                                                 |
| 153 | Estado de EMP, CAT y PIL (Parcial hasta tu corrida)                                                                        |
| 157 | `move_salesperson` también da la primera sucursal                                                                          |
| 158 | Dar de baja a un vendedor                                                                                                  |
| 159 | Alta de vendedor en dos pasos                                                                                              |
| 161 | Años de compatibilidad entre 1950 y 2100                                                                                   |
| 166 | Un proveedor con historial de vendedores no se borra: se desactiva                                                         |
| 168 | Códigos de error que la especificación no nombra (compras)                                                                 |
| 169 | `purchase_orders.vehicle_id` `set null` hasta la Fase E (ahora `restrict`)                                                 |
| 170 | El comprador es cualquier empleado                                                                                         |
| 172 | Nada permanente en TSGDEV desde los scripts (Fase C)                                                                       |
| 180 | Nada permanente en TSGDEV desde los scripts (Fase D)                                                                       |
| 181 | Anular una orden de trabajo no exige motivo                                                                                |
| 182 | `insufficient_stock` lleva la lista de faltantes en `detail`                                                               |
| 184 | La auditoría se lee con `audit.read`, solo el Admin (la especificación decía también `users.manage`, con el mismo público) |
| 186 | `audit_log` es de solo agregar                                                                                             |
| 187 | `delete_demo_vehicles` borra solo los vehículos de ejemplo sin historial                                                   |
| 188 | Un vehículo fuera de servicio no recibe órdenes nuevas (sí diagnósticos)                                                   |
| 189 | Pantalla `/auditoria`                                                                                                      |

Las decisiones 175 a 178 (Fase D) las revisaste y aprobaste; tu ajuste es la 179 (migración `20261127190000_phase_d_review`).

## 7. Lo que queda Parcial y por qué

Todo lo de las fases B a E figura como **Parcial** en `docs/features.md`, con el mismo motivo: depende de la base real. Pasa a **Hecho** cuando apliques las migraciones y me pegues la salida de `pnpm security:check` y `pnpm test:supabase`, y marques la aceptación manual. EMP, CAT y PIL siguen en Parcial por la decisión 153.
