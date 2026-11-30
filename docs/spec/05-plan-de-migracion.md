# 05. Plan de migración

## Punto de partida

TSGDEV tiene solo datos de ejemplo (25 vehículos, 57 repuestos por vehículo y 57 mantenimientos). La web puede leer de la base (`VITE_DATA_MODE=supabase`) desde la conexión del módulo de flota, pero Netlify sigue en modo de ejemplo hasta la aceptación. Por eso se puede reestructurar sin migrar datos reales y las migraciones pueden aplicarse sin esperar a los despliegues de la web.

Antes de empezar, la persona confirma con una consulta de solo lectura que no hay datos reales:

```sql
select (select count(*) from public.vehicles where not is_demo) as vehiculos_reales,
       (select count(*) from public.parts) as repuestos,
       (select count(*) from public.maintenances) as mantenimientos;
```

Si `vehiculos_reales` es mayor que 0, se detiene el plan y se decide aparte cómo conservarlos.

## Equivalencias entre lo actual y lo objetivo

| Actual                                                                               | Objetivo                           | Cómo                                                                                       |
| ------------------------------------------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| vehicles.brand y vehicles.model                                                      | vehicles.model_id                  | Crear vehicle_models con los pares distintos, enlazar y quitar las dos columnas            |
| parts (repuestos por vehículo, con costo y proveedor en texto)                       | parts (catálogo)                   | Renombrar a parts_legacy; crear el catálogo nuevo; borrar parts_legacy al cerrar la fase B |
| part_attachments                                                                     | part_files y purchase_order_files  | Renombrar a part_attachments_legacy; borrar al cerrar la fase B                            |
| maintenances                                                                         | maintenances + maintenance_type_id | Agregar la columna, sin cambiar lo demás                                                   |
| fleets, vehicle_photos, profiles, role_capabilities, role_changes, storage_deletions | Sin cambios                        | Ninguno                                                                                    |

Las columnas actuales que aquí se mencionan son las del esquema vigente. Si algún nombre difiere, manda el esquema real (`docs/data-model.md` y las migraciones).

## Orden de las migraciones

Una migración nueva por bloque, con nombre con fecha, comentada y segura de repetir. Cada una agrega sus propias políticas y las capacidades que necesita en `role_capabilities`. Ninguna edita una migración ya aplicada.

| n   | Migración                  | Contenido                                                                                                                                                                              | Fase |
| --- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | catalogs_and_people        | extensión btree_gist, employee_roles, employees, vehicle_models, part_categories, units_of_measure, maintenance_types                                                                  | A    |
| 2   | vehicles_model_and_drivers | vehicles.model_id con relleno, vehicle_drivers con su exclusión, función assign_vehicle_driver, vista vehicle_current_driver                                                           | A    |
| 3   | parts_and_suppliers        | renombrar las tablas viejas, parts, part_files, part_compatibility, suppliers, supplier_branches, salespeople, salesperson_assignments, supplier_parts, move_salesperson               | B    |
| 4   | purchasing                 | secuencia, purchase_orders (con maintenance_id, sin diagnosis_id todavía), purchase_order_items, purchase_order_files, triggers de guarda                                              | C    |
| 5   | inventory_core             | inventory_movements con los tipos purchase y adjustment, vistas inventory_stock, purchase_order_totals y part_last_purchase_price, funciones receive_purchase_order y adjust_inventory | C    |
| 6   | diagnoses                  | diagnoses y diagnosis_items; agrega purchase_orders.diagnosis_id con su regla                                                                                                          | D    |
| 7   | work_orders                | secuencia, work_orders, work_order_items y triggers de guarda                                                                                                                          | D    |
| 8   | work_inventory_and_closing | inventory_movements.work_order_item_id y el tipo work, vistas work_order_totals y vehicle_part_history, funciones close_work_order y approve_diagnosis                                 | D    |
| 9   | maintenance_types_link     | maintenances.maintenance_type_id, maintenance_type_parts, función create_work_order_for_maintenance                                                                                    | E    |
| 10  | audit_log                  | tabla, triggers y lectura con audit.read                                                                                                                                               | E    |
| 11  | vehicle_retention          | claves foráneas restrict hacia vehicles y la regla de baja del proceso 7                                                                                                               | E    |

Nota de orden: `inventory_movements` referencia renglones de compra y de trabajo, y `purchase_orders` referencia diagnósticos. Para que cada fase se pueda construir y probar sola, la tabla de movimientos nace en la fase C solo con compras y ajustes, y la fase D le agrega la salida por orden de trabajo; igual, `purchase_orders.diagnosis_id` se agrega en la fase D.

## En cada migración

1. `pnpm supabase db push --dry-run --remote` y revisión de lo que lista.
2. Confirmación de la persona; luego `pnpm supabase db push --remote`.
3. `pnpm db:types`.
4. Pruebas de PGlite de la matriz (tablas, vistas y funciones nuevas) y ampliación de `security-check.mjs`.
5. `pnpm security:check` contra TSGDEV, que debe pasar completa antes de seguir.

## Datos de ejemplo

El seed se reescribe para el modelo nuevo, con fechas relativas a hoy:

- Empleados: 1 administrador, 2 compradores, 3 mecánicos y 6 pilotos, con jefes inmediatos.
- 6 modelos de vehículo y los 25 vehículos enlazados a ellos, con sus asignaciones de piloto.
- 8 categorías, 6 unidades y unos 40 repuestos con compatibilidad por modelo.
- 3 proveedores con 2 sucursales cada uno, 6 vendedores con rotación y los repuestos que vende cada uno con precio de lista.
- 4 tipos de mantenimiento con sus repuestos sugeridos.
- Compras en todos los estados, e inventario inicial como entradas por compras recibidas; el resto, ajustes con motivo.
- Diagnósticos y órdenes de trabajo en varios estados, para que cada pantalla tenga datos.
- Los movimientos usan como autor al primer Admin existente; si no hay ninguno, el seed omite esas filas y lo avisa.

El seed del modo de ejemplo de la web (`src/data/seed.ts`) refleja lo mismo, con la clave de localStorage subida de versión.

## Capa de datos de la web

Por cada grupo de tablas, interfaces nuevas en `src/data` (repositorios y las funciones del proceso), una implementación de ejemplo que respete las mismas reglas que la base (estados, validaciones y errores con los mismos códigos) y su adaptador de Supabase en la misma fase, con los mismos casos en el contrato de repositorios (`src/data/contract`). Las pantallas solo hablan con las interfaces.

## Reversa

Como solo hay datos de ejemplo, la reversa es recargar el seed. Las tablas viejas se borran al cerrar la fase B, solo después de confirmar que nada las usa. Ninguna migración borra datos reales.
