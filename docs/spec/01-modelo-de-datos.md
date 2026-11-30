# 01. Modelo de datos

Estado objetivo en tercera forma normal: 29 tablas de negocio más `profiles`, `role_capabilities` y `role_changes`, que ya existen y no cambian. Lo que dice "existente" ya está en la base; este documento fija solo el cambio.

Convenciones: llaves primarias `uuid` salvo donde se indica llave compuesta; `created_at` y `updated_at` en toda tabla con id; RLS activado y permisos solo para `authenticated` según `03-permisos.md`.

## 1. Personas

### employee_roles (nueva)

Catálogo de roles de empleado.

| Columna    | Tipo        | Reglas                                                                     |
| ---------- | ----------- | -------------------------------------------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()                                              |
| code       | text        | not null, único. Valores iniciales: buyer, mechanic, driver, administrator |
| name       | text        | not null. En pantalla: Comprador, Mecánico, Piloto, Administrador          |
| created_at | timestamptz | not null, default now()                                                    |
| updated_at | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at()           |

### employees (nueva)

Personas que trabajan en el negocio. No son usuarios de la app, aunque pueden tener cuenta.

| Columna       | Tipo        | Reglas                                                                                                                                     |
| ------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| id            | uuid        | PK, default gen_random_uuid()                                                                                                              |
| full_name     | text        | not null                                                                                                                                   |
| phone         | text        |                                                                                                                                            |
| role_id       | uuid        | FK a employee_roles, not null                                                                                                              |
| supervisor_id | uuid        | FK a employees (on delete set null), null. Check: distinto del propio id. Un trigger impide ciclos (error supervisor_cycle)                |
| profile_id    | uuid        | FK a profiles (on delete set null), null, único: vincula al empleado con su cuenta de acceso. Solo users.manage lo fija o cambia (trigger) |
| is_active     | boolean     | not null, default true                                                                                                                     |
| created_at    | timestamptz | not null, default now()                                                                                                                    |
| updated_at    | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at()                                                                           |

## 2. Flota

### fleets (existente)

Flotas. Sin cambios.

| Columna     | Tipo        | Reglas                                                           |
| ----------- | ----------- | ---------------------------------------------------------------- |
| id          | uuid        | PK, default gen_random_uuid()                                    |
| name        | text        | not null                                                         |
| owner_name  | text        | not null                                                         |
| description | text        |                                                                  |
| created_at  | timestamptz | not null, default now()                                          |
| updated_at  | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### vehicle_models (nueva)

Marca y modelo de vehículo, para no repetir la marca en cada vehículo (3FN).

| Columna    | Tipo        | Reglas                                                           |
| ---------- | ----------- | ---------------------------------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()                                    |
| brand      | text        | not null                                                         |
| model      | text        | not null                                                         |
| created_at | timestamptz | not null, default now()                                          |
| updated_at | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

Único: (lower(brand), lower(model)).

### vehicles (existente, cambia)

Vehículos. Se reemplazan brand y model por model_id; el resto se mantiene.

| Columna                                                                            | Tipo          | Reglas                                                           |
| ---------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------- |
| id                                                                                 | uuid          | PK, default gen_random_uuid()                                    |
| fleet_id                                                                           | uuid          | FK a fleets (restrict), not null                                 |
| model_id                                                                           | uuid          | FK a vehicle_models, not null. Reemplaza a brand y model         |
| internal_code, plate, vin, year, color, type, fuel_type, mileage_km, status, notes | (sin cambios) | Como hoy, con sus restricciones                                  |
| circulation_card_expires_on, circulation_card_* , plate_image_*                    | (sin cambios) | Archivos de la tarjeta y la placa, como hoy                      |
| is_demo                                                                            | boolean       | como hoy (vehículos de ejemplo)                                  |
| created_at                                                                         | timestamptz   | not null, default now()                                          |
| updated_at                                                                         | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at() |

Estado del vehículo: available, in_shop, out_of_service (como en la base vigente). Un vehículo con órdenes de trabajo o compras ya no se puede eliminar: se marca out_of_service (ver proceso 7).

### vehicle_drivers (nueva)

Quién maneja cada vehículo y desde cuándo (resuelve piloto y vehículo, muchos a muchos). [Supuesto 1]

| Columna       | Tipo        | Reglas                                                                                                 |
| ------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| id            | uuid        | PK, default gen_random_uuid()                                                                          |
| vehicle_id    | uuid        | FK a vehicles, not null. Cascade hasta la Fase E, que la pasa a restrict (migración 11)                |
| employee_id   | uuid        | FK a employees (restrict), not null. El empleado debe tener rol driver (trigger, error invalid_driver) |
| assigned_from | date        | not null                                                                                               |
| assigned_to   | date        | null; check: igual o posterior a assigned_from                                                         |
| created_at    | timestamptz | not null, default now()                                                                                |
| updated_at    | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at()                                       |

Restricción de exclusión: un vehículo no puede tener dos asignaciones que se traslapen (extensión btree_gist). Piloto actual = la fila sin assigned_to.

### vehicle_photos (existente)

Fotos del vehículo. Sin cambios.

| Columna                                        | Tipo        | Reglas                                                           |
| ---------------------------------------------- | ----------- | ---------------------------------------------------------------- |
| id                                             | uuid        | PK, default gen_random_uuid()                                    |
| vehicle_id                                     | uuid        | FK a vehicles, cascade                                           |
| storage_path, file_name, mime_type, size_bytes |             | como hoy                                                         |
| is_primary                                     | boolean     | como hoy                                                         |
| created_at                                     | timestamptz | not null, default now()                                          |
| updated_at                                     | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

## 3. Repuestos y proveedores

### part_categories (nueva)

Categorías de repuestos (filtros, aceites, frenos, llantas).

| Columna    | Tipo        | Reglas                                                           |
| ---------- | ----------- | ---------------------------------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()                                    |
| name       | text        | not null, único (sin distinguir mayúsculas)                      |
| created_at | timestamptz | not null, default now()                                          |
| updated_at | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### units_of_measure (nueva)

Unidades (unidad, litro, galón, juego).

| Columna    | Tipo        | Reglas                                                           |
| ---------- | ----------- | ---------------------------------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()                                    |
| code       | text        | not null, único                                                  |
| name       | text        | not null                                                         |
| created_at | timestamptz | not null, default now()                                          |
| updated_at | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### parts (existente, se reemplaza)

Catálogo de repuestos. Sustituye a la tabla actual de repuestos por vehículo.

| Columna       | Tipo          | Reglas                                                                                                                             |
| ------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| id            | uuid          | PK, default gen_random_uuid()                                                                                                      |
| internal_code | text          | not null, único, en mayúsculas y sin espacios repetidos. Es la llave de negocio y la del inventario; nunca el código del proveedor |
| name          | text          | not null                                                                                                                           |
| description   | text          |                                                                                                                                    |
| category_id   | uuid          | FK a part_categories, not null                                                                                                     |
| unit_id       | uuid          | FK a units_of_measure, not null                                                                                                    |
| min_stock     | numeric(12,2) | not null, default 0, check >= 0                                                                                                    |
| notes         | text          |                                                                                                                                    |
| is_active     | boolean       | not null, default true                                                                                                             |
| created_at    | timestamptz   | not null, default now()                                                                                                            |
| updated_at    | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at()                                                                   |

### part_files (nueva)

Fotos y fichas técnicas del repuesto.

| Columna      | Tipo        | Reglas                                                           |
| ------------ | ----------- | ---------------------------------------------------------------- |
| id           | uuid        | PK, default gen_random_uuid()                                    |
| part_id      | uuid        | FK a parts, cascade                                              |
| kind         | text        | check: photo, datasheet, other                                   |
| storage_path | text        | not null                                                         |
| file_name    | text        | not null                                                         |
| mime_type    | text        | not null                                                         |
| size_bytes   | bigint      | not null                                                         |
| created_at   | timestamptz | not null, default now()                                          |
| updated_at   | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### part_compatibility (nueva)

Qué modelos de vehículo aceptan cada repuesto. [Supuesto 2]

| Columna          | Tipo        | Reglas                                                           |
| ---------------- | ----------- | ---------------------------------------------------------------- |
| part_id          | uuid        | FK a parts, cascade                                              |
| vehicle_model_id | uuid        | FK a vehicle_models, cascade                                     |
| year_from        | int         | null                                                             |
| year_to          | int         | null; check: igual o posterior a year_from                       |
| created_at       | timestamptz | not null, default now()                                          |
| updated_at       | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

Llave primaria compuesta: (part_id, vehicle_model_id).

### suppliers (nueva)

Proveedores.

| Columna    | Tipo        | Reglas                                                           |
| ---------- | ----------- | ---------------------------------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()                                    |
| name       | text        | not null, único (sin distinguir mayúsculas)                      |
| tax_id     | text        | NIT o NRC                                                        |
| phone      | text        |                                                                  |
| email      | text        |                                                                  |
| notes      | text        |                                                                  |
| is_active  | boolean     | not null, default true                                           |
| created_at | timestamptz | not null, default now()                                          |
| updated_at | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### supplier_branches (nueva)

Sucursales de un proveedor.

| Columna     | Tipo        | Reglas                                                           |
| ----------- | ----------- | ---------------------------------------------------------------- |
| id          | uuid        | PK, default gen_random_uuid()                                    |
| supplier_id | uuid        | FK a suppliers, cascade                                          |
| name        | text        | not null                                                         |
| address     | text        |                                                                  |
| phone       | text        |                                                                  |
| is_active   | boolean     | not null, default true                                           |
| created_at  | timestamptz | not null, default now()                                          |
| updated_at  | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

Único: (supplier_id, lower(name)).

### salespeople (nueva)

Vendedores de los proveedores. No pertenecen a una sucursal fija.

| Columna    | Tipo        | Reglas                                                           |
| ---------- | ----------- | ---------------------------------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()                                    |
| full_name  | text        | not null                                                         |
| phone      | text        |                                                                  |
| email      | text        |                                                                  |
| is_active  | boolean     | not null, default true                                           |
| created_at | timestamptz | not null, default now()                                          |
| updated_at | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### salesperson_assignments (nueva)

En qué sucursal está cada vendedor y desde cuándo. [Supuesto 7]

| Columna        | Tipo        | Reglas                                                           |
| -------------- | ----------- | ---------------------------------------------------------------- |
| id             | uuid        | PK, default gen_random_uuid()                                    |
| salesperson_id | uuid        | FK a salespeople, cascade                                        |
| branch_id      | uuid        | FK a supplier_branches                                           |
| assigned_from  | date        | not null                                                         |
| assigned_to    | date        | null; check posterior a assigned_from                            |
| created_at     | timestamptz | not null, default now()                                          |
| updated_at     | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

Exclusión: un vendedor no puede estar en dos sucursales a la vez. Sucursal actual = la fila sin assigned_to.

### supplier_parts (nueva)

Qué repuestos vende cada proveedor.

| Columna            | Tipo          | Reglas                                                           |
| ------------------ | ------------- | ---------------------------------------------------------------- |
| supplier_id        | uuid          | FK a suppliers, cascade                                          |
| part_id            | uuid          | FK a parts, cascade                                              |
| supplier_part_code | text          | código del proveedor; no es el código interno                    |
| list_price         | numeric(12,2) | null, check >= 0                                                 |
| list_price_on      | date          | fecha del precio de lista                                        |
| lead_time_days     | int           | null, check >= 0                                                 |
| created_at         | timestamptz   | not null, default now()                                          |
| updated_at         | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at() |

Llave primaria compuesta: (supplier_id, part_id).

## 4. Compras e inventario

### purchase_orders (nueva)

Órdenes de compra a proveedores.

| Columna        | Tipo        | Reglas                                                                             |
| -------------- | ----------- | ---------------------------------------------------------------------------------- |
| id             | uuid        | PK, default gen_random_uuid()                                                      |
| number         | int         | not null, único, de la secuencia purchase_order_number_seq. En pantalla: OC-000123 |
| supplier_id    | uuid        | FK a suppliers, not null                                                           |
| buyer_id       | uuid        | FK a employees, not null                                                           |
| vehicle_id     | uuid        | FK a vehicles, null; informativo [Supuesto 5]                                      |
| diagnosis_id   | uuid        | FK a diagnoses, null                                                               |
| maintenance_id | uuid        | FK a maintenances, null                                                            |
| status         | text        | check: draft, sent, received, cancelled; default draft                             |
| ordered_on     | date        | null; obligatoria al pasar a sent                                                  |
| received_on    | date        | null; obligatoria al pasar a received                                              |
| invoice_number | text        | null; obligatorio al pasar a received                                              |
| invoice_date   | date        | null                                                                               |
| notes          | text        |                                                                                    |
| created_by     | uuid        | FK a profiles, not null                                                            |
| created_at     | timestamptz | not null, default now()                                                            |
| updated_at     | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at()                   |

Check: no puede tener diagnosis_id y maintenance_id a la vez. El total no se guarda: vista purchase_order_totals.

### purchase_order_items (nueva)

Renglones de una orden de compra.

| Columna           | Tipo          | Reglas                                                           |
| ----------------- | ------------- | ---------------------------------------------------------------- |
| id                | uuid          | PK, default gen_random_uuid()                                    |
| purchase_order_id | uuid          | FK a purchase_orders, cascade                                    |
| part_id           | uuid          | FK a parts, not null                                             |
| quantity          | numeric(12,2) | not null, check > 0                                              |
| unit_price        | numeric(12,2) | not null, check >= 0; precio de ese día, no se recalcula         |
| created_at        | timestamptz   | not null, default now()                                          |
| updated_at        | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at() |

Único: (purchase_order_id, part_id). Solo se editan mientras la orden está en draft.

### purchase_order_files (nueva)

Facturas y otros archivos de la compra.

| Columna           | Tipo        | Reglas                                                           |
| ----------------- | ----------- | ---------------------------------------------------------------- |
| id                | uuid        | PK, default gen_random_uuid()                                    |
| purchase_order_id | uuid        | FK a purchase_orders, cascade                                    |
| kind              | text        | check: invoice, other                                            |
| storage_path      | text        | not null                                                         |
| file_name         | text        | not null                                                         |
| mime_type         | text        | not null                                                         |
| size_bytes        | bigint      | not null                                                         |
| created_at        | timestamptz | not null, default now()                                          |
| updated_at        | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### inventory_movements (nueva)

Libro de entradas y salidas. Solo se agrega; nunca se edita ni se borra. La existencia es la suma de quantity_delta.

| Columna                | Tipo          | Reglas                                                 |
| ---------------------- | ------------- | ------------------------------------------------------ |
| id                     | uuid          | PK, default gen_random_uuid()                          |
| part_id                | uuid          | FK a parts, not null                                   |
| quantity_delta         | numeric(12,2) | not null, distinto de 0. Positivo entra, negativo sale |
| kind                   | text          | check: purchase, work, adjustment                      |
| purchase_order_item_id | uuid          | FK, null                                               |
| work_order_item_id     | uuid          | FK, null                                               |
| reason                 | text          | obligatorio en adjustment                              |
| moved_on               | date          | not null, default sv_today()                           |
| created_by             | uuid          | FK a profiles, not null                                |
| created_at             | timestamptz   | not null, default now()                                |

Reglas por tipo: purchase exige delta > 0, purchase_order_item_id y ninguna otra referencia; work exige delta < 0 y work_order_item_id; adjustment exige reason y ninguna referencia. Único parcial: un movimiento purchase por renglón de compra y uno work por renglón de trabajo. Sin permisos de update ni delete para nadie.

## 5. Diagnóstico y mantenimiento

### maintenance_types (nueva)

Tipos de mantenimiento (cambio de aceite, aceite de caja, filtro de aire).

| Columna          | Tipo        | Reglas                                                           |
| ---------------- | ----------- | ---------------------------------------------------------------- |
| id               | uuid        | PK, default gen_random_uuid()                                    |
| name             | text        | not null, único (sin distinguir mayúsculas)                      |
| description      | text        |                                                                  |
| frequency_months | int         | null, check entre 1 y 24                                         |
| is_active        | boolean     | not null, default true                                           |
| created_at       | timestamptz | not null, default now()                                          |
| updated_at       | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### maintenance_type_parts (nueva)

Repuestos sugeridos de cada tipo de mantenimiento.

| Columna             | Tipo          | Reglas                                                           |
| ------------------- | ------------- | ---------------------------------------------------------------- |
| maintenance_type_id | uuid          | FK a maintenance_types, cascade                                  |
| part_id             | uuid          | FK a parts, cascade                                              |
| quantity            | numeric(12,2) | not null, check > 0                                              |
| created_at          | timestamptz   | not null, default now()                                          |
| updated_at          | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at() |

Llave primaria compuesta: (maintenance_type_id, part_id).

### maintenances (existente, cambia)

Mantenimientos programados. Se conserva todo lo actual y se agrega el tipo.

| Columna             | Tipo        | Reglas                                                                                                                                                                   |
| ------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                  | uuid        | PK, default gen_random_uuid()                                                                                                                                            |
| maintenance_type_id | uuid        | FK a maintenance_types, null. Si existe, title por defecto es el nombre del tipo                                                                                         |
| (columnas actuales) |             | vehicle_id, series_id, title, description, status, scheduled_on, recurrence_unit, recurrence_every, notes, completed_on, mileage_km, cost, completion_notes: sin cambios |
| created_at          | timestamptz | not null, default now()                                                                                                                                                  |
| updated_at          | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at()                                                                                                         |

El estado sigue siendo scheduled, completed o cancelled. Próximo y Vencido se calculan.

### diagnoses (nueva)

Diagnósticos correctivos de un vehículo.

| Columna      | Tipo        | Reglas                                                           |
| ------------ | ----------- | ---------------------------------------------------------------- |
| id           | uuid        | PK, default gen_random_uuid()                                    |
| vehicle_id   | uuid        | FK a vehicles, not null                                          |
| reported_by  | uuid        | FK a employees, not null                                         |
| diagnosed_on | date        | not null, default sv_today()                                     |
| mileage_km   | int         | null, check >= 0                                                 |
| findings     | text        | not null                                                         |
| status       | text        | check: open, approved, rejected, closed; default open            |
| notes        | text        |                                                                  |
| created_at   | timestamptz | not null, default now()                                          |
| updated_at   | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at() |

### diagnosis_items (nueva)

Repuestos que el mecánico indica en el diagnóstico, antes de que exista la orden de trabajo.

| Columna      | Tipo          | Reglas                                                           |
| ------------ | ------------- | ---------------------------------------------------------------- |
| diagnosis_id | uuid          | FK a diagnoses, cascade                                          |
| part_id      | uuid          | FK a parts                                                       |
| quantity     | numeric(12,2) | not null, check > 0                                              |
| created_at   | timestamptz   | not null, default now()                                          |
| updated_at   | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at() |

Llave primaria compuesta: (diagnosis_id, part_id). Solo se editan mientras el diagnóstico está open.

### work_orders (nueva)

Órdenes de trabajo sobre un vehículo.

| Columna        | Tipo        | Reglas                                                            |
| -------------- | ----------- | ----------------------------------------------------------------- |
| id             | uuid        | PK, default gen_random_uuid()                                     |
| number         | int         | not null, único, de work_order_number_seq. En pantalla: OT-000123 |
| vehicle_id     | uuid        | FK a vehicles, not null                                           |
| mechanic_id    | uuid        | FK a employees, not null; debe tener rol mechanic [Supuesto 3]    |
| diagnosis_id   | uuid        | FK a diagnoses, null                                              |
| maintenance_id | uuid        | FK a maintenances, null                                           |
| status         | text        | check: open, in_progress, closed, cancelled; default open         |
| opened_on      | date        | not null, default sv_today()                                      |
| closed_on      | date        | null; obligatoria al cerrar                                       |
| mileage_km     | int         | null, check >= 0; obligatorio al cerrar                           |
| description    | text        |                                                                   |
| notes          | text        |                                                                   |
| created_by     | uuid        | FK a profiles, not null                                           |
| created_at     | timestamptz | not null, default now()                                           |
| updated_at     | timestamptz | not null, default now(); lo mantiene el trigger set_updated_at()  |

Check: no puede tener diagnosis_id y maintenance_id a la vez. El costo no se guarda: vista work_order_totals.

### work_order_items (nueva)

Repuestos usados en una orden de trabajo.

| Columna       | Tipo          | Reglas                                                                                             |
| ------------- | ------------- | -------------------------------------------------------------------------------------------------- |
| id            | uuid          | PK, default gen_random_uuid()                                                                      |
| work_order_id | uuid          | FK a work_orders, cascade                                                                          |
| part_id       | uuid          | FK a parts, not null                                                                               |
| quantity      | numeric(12,2) | not null, check > 0                                                                                |
| unit_cost     | numeric(12,2) | not null, check >= 0; por defecto el precio de la última compra recibida del repuesto [Supuesto 6] |
| created_at    | timestamptz   | not null, default now()                                                                            |
| updated_at    | timestamptz   | not null, default now(); lo mantiene el trigger set_updated_at()                                   |

Único: (work_order_id, part_id). Se editan mientras la orden no esté closed ni cancelled. La salida de inventario se registra al cerrar.

## 6. Transversal

### audit_log (nueva)

Quién cambió qué y cuándo.

| Columna    | Tipo        | Reglas                                    |
| ---------- | ----------- | ----------------------------------------- |
| id         | uuid        | PK, default gen_random_uuid()             |
| table_name | text        | not null                                  |
| record_id  | uuid        | not null                                  |
| action     | text        | check: insert, update, delete             |
| changed_by | uuid        | FK a profiles, null (cambios del sistema) |
| changed_at | timestamptz | not null, default now()                   |
| details    | jsonb       | valores relevantes antes y después        |

Se llena con triggers en: vehicles, vehicle_drivers, employees, suppliers, purchase_orders y work_orders (cambios de estado), y en las funciones de inventario. Solo lectura para quien tenga users.manage.

## Vistas

Todas con `security_invoker = true`, para que respeten RLS.

| Vista                                               | Columnas                                                           | Definición                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| inventory_stock                                     | part_id, stock, min_stock, below_min                               | stock = suma de quantity_delta por repuesto (0 si no hay movimientos); below_min = stock < min_stock |
| purchase_order_totals                               | purchase_order_id, items_count, total                              | total = suma de quantity por unit_price                                                              |
| work_order_totals                                   | work_order_id, items_count, total_cost                             | total_cost = suma de quantity por unit_cost                                                          |
| part_last_purchase_price                            | part_id, unit_price, received_on                                   | Precio del renglón más reciente de una orden en estado received                                      |
| vehicle_current_driver                              | vehicle_id, employee_id, assigned_from                             | Asignación sin assigned_to                                                                           |
| vehicle_part_history                                | vehicle_id, part_id, work_order_id, quantity, unit_cost, closed_on | Renglones de órdenes de trabajo cerradas del vehículo; es el historial de repuestos del vehículo     |
| salesperson_current_branch                          | salesperson_id, branch_id, assigned_from                           | Asignación sin assigned_to                                                                           |
| vehicle_next_maintenance y fleet_maintenance_alerts | (existentes)                                                       | Se mantienen                                                                                         |

## Funciones (RPC)

Todas transaccionales, con `search_path` fijo, ejecutables solo por `authenticated` y con su capacidad validada dentro de la función. Detalle de cada una en el proceso que la usa.

| Función                                                                 | Proceso | Qué hace                                                                                                   |
| ----------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| approve_diagnosis(diagnosis_id, mechanic_id)                            | 1       | Aprueba el diagnóstico, crea la orden de trabajo con sus repuestos y una orden de compra con los faltantes |
| create_work_order_for_maintenance(maintenance_id, mechanic_id)          | 2       | Crea la orden de trabajo y la compra de faltantes de un mantenimiento programado                           |
| receive_purchase_order(purchase_order_id, invoice_number, invoice_date) | 3       | Recibe la orden completa y registra una entrada por renglón                                                |
| close_work_order(work_order_id, mileage_km, notes)                      | 4       | Cierra la orden, registra las salidas, sube el odómetro y completa el mantenimiento de origen              |
| adjust_inventory(part_id, quantity_delta, reason)                       | 5       | Registra un ajuste con su motivo                                                                           |
| assign_vehicle_driver(vehicle_id, employee_id, assigned_from)           | 6       | Cierra la asignación vigente y crea la nueva                                                               |
| end_vehicle_driver(vehicle_id)                                          | 6       | Pone `assigned_to` en hoy (El Salvador) en la asignación vigente; error no_active_assignment si no hay     |
| move_salesperson(salesperson_id, branch_id, assigned_from)              | 8       | Cierra la asignación vigente y crea la nueva                                                               |

## Índices mínimos

vehicles(fleet_id, model_id), vehicle_drivers(vehicle_id, employee_id), parts(category_id), part_compatibility(vehicle_model_id), supplier_parts(part_id), purchase_orders(supplier_id, status), purchase_order_items(part_id), inventory_movements(part_id, moved_on), work_orders(vehicle_id, status), work_order_items(part_id), diagnoses(vehicle_id, status), audit_log(table_name, record_id, changed_at).

## Verificación de la tercera forma normal

- Ninguna tabla guarda el nombre de otra entidad: solo su llave.
- Ningún total ni existencia se guarda: se calculan con vistas.
- Los precios y costos de los renglones son hechos históricos de ese día; no violan la 3FN.
- Listas, estados y roles viven en catálogos o con valores permitidos; no hay texto libre repetido.
