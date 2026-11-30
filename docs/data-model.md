# Modelo de datos (Supabase)

Esquema de la base del proyecto de desarrollo **TSGDEV**. Las migraciones están en `supabase/migrations/`, en orden por fecha:

| Migración                                       | Contenido                                                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261124120000_base_profiles.sql`              | Funciones base (`set_updated_at`, `normalize_code`, `sv_today`), `profiles` e `is_fleet_admin()`                                                                                      |
| `20261124120100_fleet_tables.sql`               | Flotas, vehículos, fotos, repuestos, adjuntos, mantenimientos y la cola `storage_deletions`                                                                                           |
| `20261124120200_functions_views.sql`            | Funciones RPC y vistas                                                                                                                                                                |
| `20261124120300_storage_vehicle_files.sql`      | Bucket `vehicle-files` y sus políticas                                                                                                                                                |
| `20261124130000_revoke_rls_auto_enable.sql`     | Quita a la API el permiso sobre `rls_auto_enable()`, función de Supabase (si existe)                                                                                                  |
| `20261125120000_roles_capabilities.sql`         | Roles Jefatura y Operario, matriz `role_capabilities`, políticas por capacidad, gestión de usuarios y auditoría `role_changes`                                                        |
| `20261125140000_catalogs_and_people.sql`        | Fase A: `btree_gist`, `employee_roles`, `employees`, `vehicle_models`, `part_categories`, `units_of_measure`, `maintenance_types`; capacidades `catalogs.manage` y `employees.manage` |
| `20261125140100_vehicles_model_and_drivers.sql` | Fase A: `vehicles.model_id` (reemplaza `brand` y `model`), `vehicle_drivers`, vista `vehicle_current_driver`, funciones `assign_vehicle_driver` y `end_vehicle_driver`                |

La especificación de lo que viene (repuestos, compras, inventario, órdenes de trabajo) está en `docs/spec/`; este documento describe lo que ya está en las migraciones.

La web todavía corre con los datos de ejemplo. Con `VITE_AUTH_MODE=supabase` el inicio de sesión ya es real (Supabase Auth, `profiles` y `my_capabilities()`) y la pantalla Usuarios usa las funciones de esta base; conectar flotas, vehículos y archivos queda para la fase siguiente.

## Diagrama

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "tiene"
  FLEETS ||--o{ VEHICLES : "restrict"
  VEHICLES ||--o{ VEHICLE_PHOTOS : "cascade"
  VEHICLES ||--o{ PARTS : "cascade"
  PARTS ||--o{ PART_ATTACHMENTS : "cascade"
  VEHICLES ||--o{ MAINTENANCES : "cascade"
  VEHICLE_MODELS ||--o{ VEHICLES : "restrict"
  VEHICLES ||--o{ VEHICLE_DRIVERS : "cascade (restrict en la Fase E)"
  EMPLOYEES ||--o{ VEHICLE_DRIVERS : "restrict"
  EMPLOYEE_ROLES ||--o{ EMPLOYEES : "restrict"
  EMPLOYEES ||--o{ EMPLOYEES : "supervisor_id, set null"
  PROFILES |o--o| EMPLOYEES : "profile_id, set null"
  PROFILES }o--|| ROLE_CAPABILITIES : "role"
  AUTH_USERS ||--o{ ROLE_CHANGES : "changed_by / target_user"

  PROFILES {
    uuid id PK "= auth.users.id"
    text full_name
    text role "fleet_admin | manager | operator | operations | driver | observer"
    boolean is_active
  }
  FLEETS {
    uuid id PK
    text name
    text owner_name
    text description
  }
  VEHICLES {
    uuid id PK
    uuid fleet_id FK
    text internal_code "único, mayúsculas"
    text plate "única, mayúsculas"
    text vin
    uuid model_id FK "vehicle_models"
    smallint year
    text color
    text type
    text fuel_type
    integer mileage_km
    text status
    text notes
    boolean is_demo
    date circulation_card_expires_on
    text circulation_card_path "y datos del archivo"
    text plate_image_path "y datos del archivo"
  }
  VEHICLE_PHOTOS {
    uuid id PK
    uuid vehicle_id FK
    text storage_path
    text file_name
    text mime_type
    integer size_bytes
    boolean is_primary "una por vehículo"
  }
  PARTS {
    uuid id PK
    uuid vehicle_id FK
    text name
    text part_number
    text purchased_from
    date purchase_date
    numeric quantity "10,2 y mayor que 0"
    numeric unit_cost "12,2 y 0 o más"
    text notes
  }
  PART_ATTACHMENTS {
    uuid id PK
    uuid part_id FK
    text kind "invoice | photo | other"
    text storage_path
    text file_name
    text mime_type
    integer size_bytes
  }
  MAINTENANCES {
    uuid id PK
    uuid vehicle_id FK
    uuid series_id
    text title
    text description
    text status "scheduled | completed | cancelled"
    date scheduled_on
    text recurrence_unit "months o nulo"
    smallint recurrence_every "1 a 24"
    text notes
    date completed_on
    integer mileage_km
    numeric cost
    text completion_notes
  }
  STORAGE_DELETIONS {
    uuid id PK
    text storage_path
  }
  ROLE_CAPABILITIES {
    text role PK
    text capability PK
  }
  ROLE_CHANGES {
    uuid id PK
    uuid changed_by FK
    uuid target_user FK
    text action "assign_role | set_active"
    text role_before
    text role_after
    boolean active_before
    boolean active_after
  }
  VEHICLE_MODELS {
    uuid id PK
    text brand "único con model, sin distinguir mayúsculas"
    text model
  }
  EMPLOYEE_ROLES {
    uuid id PK
    text code "buyer | mechanic | driver | administrator"
    text name
  }
  EMPLOYEES {
    uuid id PK
    text full_name
    text phone
    uuid role_id FK
    uuid supervisor_id FK "sin ciclos"
    uuid profile_id FK "único; solo users.manage"
    boolean is_active
  }
  VEHICLE_DRIVERS {
    uuid id PK
    uuid vehicle_id FK
    uuid employee_id FK "rol driver"
    date assigned_from
    date assigned_to "null = vigente"
  }
  PART_CATEGORIES {
    uuid id PK
    text name "único, sin distinguir mayúsculas"
  }
  UNITS_OF_MEASURE {
    uuid id PK
    text code "único"
    text name
  }
  MAINTENANCE_TYPES {
    uuid id PK
    text name "único, sin distinguir mayúsculas"
    text description
    integer frequency_months "1 a 24 o null"
    boolean is_active
  }
```

Todas las tablas tienen `id uuid`, `created_at` y `updated_at`, que mantiene el trigger `set_updated_at`. La excepción es `storage_deletions`: es una cola en la que solo se agrega y se borra, así que no lleva `updated_at`.

## Tablas y reglas

**profiles**

- Hay una fila por usuario de Auth, y se borra con él.
- Al crear un usuario, el trigger `on_auth_user_created` le crea el perfil como `observer` e **inactivo**, para que nadie entre con permisos por accidente.
- El rol y `is_active` cambian **solo** con `assign_role` y `set_user_active` (pantalla Usuarios). Nadie puede escribir `profiles` directamente por la API. El primer administrador se activa a mano en el SQL Editor (ver `docs/supabase-setup.md`).
- Roles: `fleet_admin` (Administrador), `manager` (Jefatura) y `operator` (Operario) usan la web. `driver`, `observer` y el valor antiguo `operations` están reservados: no tienen capacidades y reciben acceso denegado.

**role_capabilities** y **role_changes**

- `role_capabilities (role, capability)` es la matriz de permisos (ver "Roles y permisos"). Se lee con `data.read` y no se escribe por la API. Una prueba la compara con `apps/web/src/domain/permissions.ts`.
- `role_changes` guarda cada cambio de rol o de estado: quién (`changed_by`), a quién (`target_user`), antes, después y cuándo. Solo la escriben las funciones de usuarios y solo la lee quien tiene `users.manage`.

**fleets**

- Nombre (hasta 60 caracteres), dueño (hasta 120) y descripción opcional.
- "Flota 1" y "Flota 2" son flotas **reales**: sus dueños se editan desde la app.

**vehicles**

- Lleva todos los campos de la ficha.
- **La placa y el código interno son únicos en toda la base**, no por flota, igual que el mock (decisión 18).
  - El trigger `vehicles_normalize_codes` los guarda en mayúsculas, sin espacios al inicio ni al final y con un solo espacio entre palabras: la misma regla que `normalizeCode`. Un `CHECK` lo vuelve a exigir.
  - Un índice `UNIQUE` sobre cada columna da el error `23505`, que se traduce a `DuplicateValueError`.
- El VIN es opcional y, si existe, tiene 17 caracteres sin I, O ni Q. El año va de 1980 a 2100 (el formulario limita al año actual más uno) y el kilometraje es 0 o más.
- `fleet_id` es `ON DELETE RESTRICT`: **una flota con vehículos no se borra**. El error `23503` se traduce a `FleetHasVehiclesError`.
- **`is_demo`** marca los vehículos de ejemplo que carga `seed.sql`.
- Tarjeta de circulación (`circulation_card_*`) y foto de la placa (`plate_image_*`):
  - Se guarda la ruta en el bucket más el nombre, el tipo, el tamaño y la fecha de subida, que es lo que muestra la ficha (`StoredFileRef`).
  - Los cinco campos van todos llenos o todos vacíos.
  - La ruta debe estar dentro de la carpeta del propio vehículo, el objeto debe existir ya en el bucket y no puede estar en la cola de borrado (trigger `vehicles_check_files`).
  - La placa solo admite imágenes.
  - Sin `vehicles.edit` (Operario) solo se pueden cambiar estas columnas, y quitar el archivo exige `files.delete` (trigger `vehicles_guard_update`).

**vehicle_photos**

- Hasta **12 fotos** por vehículo: el trigger lanza `photo_limit`, que se traduce a `PhotoLimitError`, y bloquea el vehículo para contar las subidas en paralelo de a una.
- **La primera foto queda como principal automáticamente.**
- El índice único parcial `(vehicle_id) WHERE is_primary` garantiza **una sola principal**.
- La ruta debe estar en `{vehicle_id}/photos/`, el objeto debe existir y no estar en la cola; cada ruta es única.
- Después de creada, solo se puede actualizar `is_primary` (permiso de columna): la ruta, el nombre y el tamaño son inmutables.

**parts**

- `quantity numeric(10,2)` mayor que 0, para admitir medidas como 4.5 litros.
- `unit_cost numeric(12,2)` opcional y de 0 o más.
- `purchase_date` opcional.
- El nombre y "dónde se compró" son obligatorios.

**part_attachments**

- `kind` es `invoice`, `photo` u `other`.
- La ruta debe estar en `{vehicle_id}/parts/{part_id}/`, el objeto debe existir y no estar en la cola; cada ruta es única.
- Después de creado, solo se puede actualizar `kind` (permiso de columna).

**maintenances**

- Estados guardados: `scheduled`, `completed` y `cancelled`. "Próximo" y "Vencido" se calculan (ver las vistas).
- **Repetición:**
  - `recurrence_unit` y `recurrence_every` van los dos llenos o los dos vacíos.
  - Hoy solo existe `'months'`, de 1 a 24.
  - Para agregar repetición por kilómetros: sumar `'km'` al `CHECK` de la unidad y un `CHECK` con su rango. No hay que migrar los datos existentes.
- `series_id` agrupa el historial de una serie.
- Datos de cierre: `completed_on`, `mileage_km`, `cost` y `completion_notes`.
- **Hecho exige `completed_on`.**
- **Solo los programados cambian:** el trigger `maintenances_only_scheduled_change` lanza `maintenance_not_scheduled`, que se traduce a `MaintenanceNotScheduledError`. A los hechos y cancelados solo se les puede borrar (decisión 44).

**Borrado**

- Borrar un vehículo borra en cascada sus fotos, sus repuestos (con sus adjuntos) y sus mantenimientos.
- Borrar una flota con vehículos falla.

**Fase A: personas y catálogos**

- `employee_roles`: catálogo fijo (`buyer`, `mechanic`, `driver`, `administrator`; en pantalla Comprador, Mecánico, Piloto, Administrador). Se lee con `data.read` y nadie lo escribe por la API.
- `employees`: nombre, teléfono, rol, jefe inmediato, cuenta vinculada y estado.
  - El trigger `employees_prevent_cycle` rechaza un jefe que dependa, directa o indirectamente, del empleado (`P0001 supervisor_cycle`); un bloqueo de transacción serializa los cambios de jerarquía. El `CHECK` `employees_supervisor_not_self` lo respalda.
  - `profile_id` es único y solo lo fija o cambia `users.manage` (trigger `employees_guard_profile`, `42501 not_authorized`), con la misma técnica que `vehicles_guard_update`: mira el rol que ejecuta la sentencia.
  - Borrar un jefe deja a su equipo sin jefe (`set null`). Un empleado con asignaciones de vehículo no se borra (`restrict`, `23503`): se desactiva.
- `vehicle_models` (marca y modelo, únicos sin distinguir mayúsculas), `part_categories` (nombre único), `units_of_measure` (código único) y `maintenance_types` (nombre único, frecuencia de 1 a 24 meses o sin frecuencia, activo). Se leen con `data.read` y se escriben con `catalogs.manage`. Un modelo con vehículos no se borra (`restrict`).
- `vehicles.model_id` reemplaza a `brand` y `model`. La migración creó un modelo por cada par distinto (sin distinguir mayúsculas ni espacios de los extremos), enlazó cada vehículo y borró las dos columnas.
- `vehicle_drivers`: quién maneja cada vehículo y desde cuándo. Un solo piloto a la vez por vehículo: la restricción de exclusión `vehicle_drivers_no_overlap` (`btree_gist`, rangos `[assigned_from, assigned_to]`, el abierto llega al infinito) lo garantiza para cualquiera que escriba. El trigger `vehicle_drivers_check_driver` exige el rol `driver`. Se lee con `data.read`; nadie la escribe por la API: solo `assign_vehicle_driver` y `end_vehicle_driver`. Borrar un vehículo borra sus asignaciones hasta la Fase E.

**Índices**

- `vehicles(fleet_id)`, `vehicles(plate)` y `vehicles(internal_code)` (únicos).
- `vehicle_photos(vehicle_id, created_at)`, `parts(vehicle_id, purchase_date)` y `part_attachments(part_id)`.
- `maintenances(vehicle_id)`, `maintenances(series_id)` y `maintenances(scheduled_on) WHERE status = 'scheduled'`.
- Fase A: `vehicles(fleet_id, model_id)`, `vehicles(model_id)`, `employees(role_id)`, `employees(supervisor_id)`, `vehicle_drivers(vehicle_id, employee_id)`, `vehicle_drivers(employee_id)` y los únicos `vehicle_models(lower(brand), lower(model))`, `part_categories(lower(name))`, `maintenance_types(lower(name))`, `units_of_measure(code)`, `employees(profile_id)`.

## Fase B: catálogo de repuestos y proveedores

Migración `20261127130000_parts_and_suppliers` (especificación: `docs/spec/01-modelo-de-datos.md`, sección 3; proceso 8).

| Tabla                     | Qué guarda                               | Reglas                                                                                                                                        | select    | insert                       | update                     | delete           |
| ------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------- | -------------------------- | ---------------- |
| `parts`                   | Catálogo de repuestos                    | `internal_code` único, en mayúsculas y con espacios simples (trigger `parts_normalize_code`); `min_stock >= 0`; categoría y unidad `restrict` | data.read | parts.create                 | parts.edit                 | parts.delete     |
| `part_files`              | Fotos y fichas                           | Ruta `parts/{part_id}/...` ya subida (`part_files_check_file`); solo `kind` cambia; al borrar va a la cola                                    | data.read | files.upload                 | files.upload (solo `kind`) | files.delete     |
| `part_compatibility`      | Modelos compatibles                      | PK (part_id, vehicle_model_id); años 1950–2100, final ≥ inicial                                                                               | data.read | parts.create                 | parts.edit                 | parts.delete     |
| `suppliers`               | Proveedores                              | Nombre único sin distinguir mayúsculas                                                                                                        | data.read | suppliers.manage             | suppliers.manage           | suppliers.manage |
| `supplier_branches`       | Sucursales                               | (supplier_id, lower(name)) único                                                                                                              | data.read | suppliers.manage             | suppliers.manage           | suppliers.manage |
| `salespeople`             | Vendedores                               | Dar de baja cierra la asignación vigente (trigger)                                                                                            | data.read | suppliers.manage             | suppliers.manage           | suppliers.manage |
| `salesperson_assignments` | Sucursal de cada vendedor y desde cuándo | Exclusión: nunca dos vigentes; `branch_id` restrict                                                                                           | data.read | ninguna (`move_salesperson`) | ninguna                    | ninguna          |
| `supplier_parts`          | Repuestos que vende cada proveedor       | PK (supplier_id, part_id); precio ≥ 0; plazo ≥ 0                                                                                              | data.read | suppliers.manage             | suppliers.manage           | suppliers.manage |

- Vista `salesperson_current_branch` (security_invoker): asignaciones sin `assigned_to`.
- Función `move_salesperson(p_salesperson_id, p_branch_id, p_assigned_from)` (security definer, `suppliers.manage` dentro): cierra la vigente el día anterior y abre la nueva; también da la primera sucursal. Errores: `not_authorized`, `invalid_salesperson`, `invalid_branch`, `already_in_branch`, `invalid_date`.
- Capacidad nueva `suppliers.manage` (Admin y Jefatura).
- Tablas viejas: `parts_legacy` y `part_attachments_legacy` hasta `20261128900000_drop_legacy_parts` (aplicar al final).

## Fase C: compras e inventario

Migraciones `20261127140000_purchasing` y `20261127150000_inventory_core` (procesos 3 y 5).

| Tabla                  | Reglas                                                                                                                                                                                                      | select    | insert                           | update                                                                             | delete                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------- |
| `purchase_orders`      | Número de `purchase_order_number_seq` (OC-000123); estados `draft`, `sent`, `received`, `cancelled` con `purchase_orders_guard`; `created_by` = el usuario; factura única por proveedor entre las recibidas | data.read | purchases.create (solo borrador) | purchases.edit o purchases.cancel, solo draft o sent; recibida solo con la función | purchases.delete, solo draft o cancelled |
| `purchase_order_items` | Cantidad > 0, precio ≥ 0, un renglón por repuesto                                                                                                                                                           | data.read | purchases.edit, solo en borrador | igual                                                                              | igual                                    |
| `purchase_order_files` | Ruta `purchases/{order_id}/...` ya subida; al borrar va a la cola                                                                                                                                           | data.read | files.upload                     | ninguna                                                                            | files.delete                             |
| `inventory_movements`  | Solo se agrega (trigger `append_only`); `purchase` (> 0, con renglón de compra) o `adjustment` (con motivo de 5 caracteres o más)                                                                           | data.read | ninguna (funciones)              | ninguna, para nadie                                                                | ninguna, para nadie                      |

- Vistas: `inventory_stock` (existencia = suma de movimientos; `below_min`), `purchase_order_totals`, `part_last_purchase_price`.
- `receive_purchase_order(p_order_id, p_invoice_number, p_invoice_date)`: `purchases.receive`; errores `order_not_sent`, `order_without_items`, `invoice_number_required`, `duplicate_invoice`; una entrada por renglón, todo o nada.
- `adjust_inventory(p_part_id, p_quantity_delta, p_reason)`: `inventory.adjust`; errores `invalid_part`, `invalid_quantity`, `reason_required`, `negative_stock`.
- Capacidades nuevas: `purchases.create`, `purchases.edit`, `purchases.receive` (los tres roles); `purchases.cancel`, `purchases.delete`, `inventory.adjust` (Admin y Jefatura).

## Funciones

Todas fijan `search_path`. Ningún rol `anon` ni `PUBLIC` puede ejecutarlas; las que usa la API se conceden solo a `authenticated`.

| Función                                                                                                      | Tipo                     | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `has_capability(cap)`                                                                                        | security definer, stable | Verdadero si el perfil de la sesión está **activo** y su rol tiene esa capacidad. Es la condición de todas las políticas.                                                                                                                                                                                                                                                                                                                                         |
| `my_capabilities()`                                                                                          | security definer, stable | Las capacidades del usuario de la sesión (vacía si está inactivo). La web la lee al iniciar sesión.                                                                                                                                                                                                                                                                                                                                                               |
| `assert_capability(cap)`                                                                                     | stable                   | Lanza `42501 not_authorized` si falta la capacidad. La usan las funciones RPC.                                                                                                                                                                                                                                                                                                                                                                                    |
| `is_fleet_admin()`                                                                                           | security definer, stable | Solo informativa (`fleet_admin` activo). Ninguna política ni función la usa; se quitará en una migración futura.                                                                                                                                                                                                                                                                                                                                                  |
| `list_users()`                                                                                               | security definer         | Exige `users.manage`. Devuelve id, correo (de `auth.users`, sin copiarlo), nombre, rol, estado y fecha de alta.                                                                                                                                                                                                                                                                                                                                                   |
| `assign_role(p_user_id, p_role)`                                                                             | security definer         | Exige `users.manage`. Solo `fleet_admin`, `manager` u `operator` (`22023 invalid_role`). Nunca deja el sistema sin un Admin activo (`P0001 last_active_admin`). Registra el cambio en `role_changes`.                                                                                                                                                                                                                                                             |
| `set_user_active(p_user_id, p_active)`                                                                       | security definer         | Exige `users.manage`. Activa o desactiva, con la misma protección del último Admin y su registro en `role_changes`.                                                                                                                                                                                                                                                                                                                                               |
| `private.bump_vehicle_odometer(vehicle, km)`                                                                 | security definer         | Esquema `private`, que la API no expone. Exige `maintenances.edit` y solo **sube** `vehicles.mileage_km`. La llama `complete_maintenance` para que el Operario registre el kilometraje sin `vehicles.edit`.                                                                                                                                                                                                                                                       |
| `sv_today()`                                                                                                 | stable                   | La fecha de hoy en `America/El_Salvador`.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `complete_maintenance(p_maintenance_id, p_completed_on, p_mileage_km, p_cost, p_notes, p_next_scheduled_on)` | security invoker         | Una sola transacción: marca como hecho; si se repite y llega una fecha, crea el siguiente (misma serie, título, descripción y repetición, sin notas); sube el odómetro si el kilometraje es mayor. Devuelve `{ maintenance_id, next_id, odometer: { previous_km, new_km } \| null }`. La fecha del siguiente la calcula la app (regla de meses calendario, decisión 41).                                                                                          |
| `set_primary_vehicle_photo(p_photo_id)`                                                                      | security invoker         | Cambia la foto principal sin violar el índice único.                                                                                                                                                                                                                                                                                                                                                                                                              |
| `remove_vehicle_photo(p_photo_id)`                                                                           | security invoker         | Borra la foto. Si era la principal, pasa a serlo la más antigua que quede. Devuelve la ruta del archivo.                                                                                                                                                                                                                                                                                                                                                          |
| `delete_demo_vehicles()`                                                                                     | security invoker         | Borra los vehículos con `is_demo = true`, con su cascada, y devuelve cuántos borró. Sus archivos van a la cola. No toca las flotas.                                                                                                                                                                                                                                                                                                                               |
| `demo_vehicle_count()`                                                                                       | security invoker         | Cuántos vehículos de ejemplo quedan, para mostrar u ocultar el botón "Borrar vehículos de ejemplo".                                                                                                                                                                                                                                                                                                                                                               |
| `is_valid_vehicle_file_path(name)`                                                                           | security invoker         | Valida la ruta de un archivo del bucket (usada por las políticas de Storage).                                                                                                                                                                                                                                                                                                                                                                                     |
| `assign_vehicle_driver(p_vehicle_id, p_employee_id, p_assigned_from)`                                        | security definer         | Proceso 6. Exige `vehicles.edit`. Bloquea el vehículo, valida y, en una transacción, cierra la asignación vigente con el día anterior a `p_assigned_from` y crea la nueva. Errores: `not_authorized` (42501), `not_found` (P0002), `invalid_driver` (empleado inactivo o sin rol piloto), `vehicle_out_of_service`, `invalid_date` (futura, no posterior al inicio de la última asignación o, si terminó, a su fin) y `already_assigned`. Devuelve la fila nueva. |
| `end_vehicle_driver(p_vehicle_id)`                                                                           | security definer         | Proceso 6, "Terminar asignación". Exige `vehicles.edit`. Pone `assigned_to = sv_today()` en la asignación vigente. Errores: `not_authorized` (42501), `not_found` (P0002) y `no_active_assignment`. Devuelve la fila.                                                                                                                                                                                                                                             |

Las funciones RPC de datos son **security invoker**: corren con los permisos de quien llama, así que RLS sigue aplicando. Además, empiezan con `assert_capability(...)`: `complete_maintenance` exige `maintenances.edit` (y `maintenances.create` si crea el siguiente), `set_primary_vehicle_photo` exige `files.upload`, `remove_vehicle_photo` exige `files.delete`, y `delete_demo_vehicles` y `demo_vehicle_count` exigen `demo.delete`. Así, un rol sin la capacidad recibe un error claro en vez de un resultado vacío.

Códigos de error que verá el adaptador:

| Código                                                                                                              | Situación                                                         |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `42501`                                                                                                             | Sin permiso                                                       |
| `23505`                                                                                                             | Placa o código duplicado                                          |
| `23503`                                                                                                             | Flota con vehículos                                               |
| `23514`                                                                                                             | Violación de un `CHECK`                                           |
| `P0001` con `photo_limit`                                                                                           | Más de 12 fotos                                                   |
| `P0001` con `maintenance_not_scheduled`                                                                             | Mantenimiento que no está programado                              |
| `P0002`                                                                                                             | No encontrado                                                     |
| `22023` con `completed_on_in_future`                                                                                | Fecha realizada en el futuro                                      |
| `22023` con `file_path_outside_folder`, `file_not_uploaded` o `file_queued_for_deletion`                            | Ruta de archivo no aceptada                                       |
| `22023` con `invalid_role`                                                                                          | Rol que no se asigna desde la app                                 |
| `P0001` con `last_active_admin`                                                                                     | Quedaría el sistema sin Admin activo                              |
| `P0001` con `supervisor_cycle`                                                                                      | Jefe que formaría un ciclo                                        |
| `P0001` con `invalid_driver`, `vehicle_out_of_service`, `invalid_date`, `already_assigned` o `no_active_assignment` | Reglas del proceso 6                                              |
| `23503` en `vehicle_drivers` o `vehicles`                                                                           | Empleado con asignaciones o modelo con vehículos (en uso)         |
| `23505` en `*_name_key`, `vehicle_models_brand_model_key` o `units_of_measure_code_key`                             | Nombre de catálogo repetido                                       |
| `23P01` en `vehicle_drivers_no_overlap`                                                                             | Dos asignaciones traslapadas (solo escribiendo sin las funciones) |

La capa de ejemplo de la web lanza `RuleError` con el mismo código (`invalid_driver`, `supervisor_cycle`, `in_use`, `duplicate`, `account_taken`, etc.); el adaptador de Supabase (Fase F) traducirá los códigos de la base a esos mismos errores.

## Vistas

Todas usan `security_invoker = true`: leen las tablas con los permisos y el RLS de quien consulta. "Hoy" es `sv_today()`.

- **`fleets_with_stats`:** las flotas con `vehicle_count`, para `listWithStats`.
- **`vehicle_next_maintenance`:** el mantenimiento programado más cercano de cada vehículo, con `fleet_id`, `title`, `scheduled_on`, `days_until` y `state`:
  - `overdue`: antes de hoy.
  - `due_soon`: de hoy a 15 días.
  - `upcoming`: después.

  Sirve para la columna "Próximo mantenimiento" y para el filtro de vencidos.

- **`fleet_maintenance_alerts`:** por flota, `overdue_count` y `due_soon_count`. Cuenta **mantenimientos**, no vehículos (decisión 45).
- **`vehicle_current_driver`:** `vehicle_id`, `employee_id` y `assigned_from` de cada asignación sin `assigned_to` (el piloto actual). Por eso `assign_vehicle_driver` no acepta fechas futuras.

## Roles y permisos

| Capacidad                                                                               | Administrador (`fleet_admin`) | Jefatura (`manager`) | Operario (`operator`) |
| --------------------------------------------------------------------------------------- | ----------------------------- | -------------------- | --------------------- |
| `data.read`: ver todo (precios, totales y costos incluidos)                             | sí                            | sí                   | sí                    |
| `files.upload`: subir y reemplazar tarjeta, placa y fotos; marcar la principal          | sí                            | sí                   | sí                    |
| `parts.create`, `parts.edit`: crear y editar repuestos y sus adjuntos (cambiar el tipo) | sí                            | sí                   | sí                    |
| `maintenances.create`, `maintenances.edit`: programar, editar, completar y cancelar     | sí                            | sí                   | sí                    |
| `vehicles.create`, `vehicles.edit`, `vehicles.delete`                                   | sí                            | sí                   | no                    |
| `files.delete`: quitar fotos, adjuntos, tarjeta o placa                                 | sí                            | sí                   | no                    |
| `parts.delete`, `maintenances.delete`                                                   | sí                            | sí                   | no                    |
| `catalogs.manage`: modelos de vehículo, categorías, unidades y tipos de mantenimiento   | sí                            | sí                   | no                    |
| `employees.manage`: crear, editar, desactivar y borrar empleados                        | sí                            | sí                   | no                    |
| `fleets.manage`, `users.manage` (también el vínculo empleado–cuenta), `demo.delete`     | sí                            | no                   | no                    |

Asignar y terminar la asignación de un piloto, y trasladar vehículos de flota, es `vehicles.edit`.

`driver`, `observer` y `operations` no tienen ninguna. Un perfil inactivo tampoco, sea cual sea su rol. Las cuentas nacen como `observer` inactivo y el Admin las activa y les asigna rol desde la pantalla Usuarios. No hay superadmin.

## Seguridad (RLS)

Reglas del proyecto, que se cumplen en cada migración: **RLS activado en toda tabla**, privilegios explícitos **solo para `authenticated`** y **nada para `anon`**.

| Tabla               | select                                        | insert                  | update                                                         | delete                                        |
| ------------------- | --------------------------------------------- | ----------------------- | -------------------------------------------------------------- | --------------------------------------------- |
| `fleets`            | `data.read`                                   | `fleets.manage`         | `fleets.manage`                                                | `fleets.manage`                               |
| `vehicles`          | `data.read`                                   | `vehicles.create`       | `vehicles.edit` o `files.upload` (más `vehicles_guard_update`) | `vehicles.delete`                             |
| `vehicle_photos`    | `data.read`                                   | `files.upload`          | `files.upload` (solo `is_primary`)                             | `files.delete`                                |
| `parts`             | `data.read`                                   | `parts.create`          | `parts.edit`                                                   | `parts.delete`                                |
| `part_attachments`  | `data.read`                                   | `files.upload`          | `parts.edit` (solo `kind`)                                     | `files.delete`                                |
| `maintenances`      | `data.read`                                   | `maintenances.create`   | `maintenances.edit`                                            | `maintenances.delete`                         |
| `profiles`          | solo el propio                                | no                      | no                                                             | no                                            |
| `role_capabilities` | `data.read`                                   | no                      | no                                                             | no                                            |
| `role_changes`      | `users.manage`                                | no (solo las funciones) | no                                                             | no                                            |
| `storage_deletions` | `data.read`                                   | no (solo los triggers)  | no                                                             | `data.read`, y solo si el objeto ya no existe |
| Vistas              | por el RLS de las tablas (`security_invoker`) |                         |                                                                |                                               |

- Cada política llama a `(select public.has_capability('...'))`; el `select` envolvente hace que Postgres la evalúe una vez por consulta y no por fila.
- **`vehicles_guard_update`:** el Operario puede actualizar un vehículo solo para cambiar las columnas de la tarjeta y la placa. Quitar uno de esos archivos exige `files.delete` a cualquiera. Cualquier otra columna (marca, kilometraje, estado) exige `vehicles.edit` y da `42501`.
- **Odómetro sin `vehicles.edit`:** `complete_maintenance` llama a `private.bump_vehicle_odometer`, que es security definer. El disparador deja pasar esa actualización porque mira **el rol que ejecuta la sentencia** (`current_user`): las peticiones de la API corren siempre como `authenticated` y el cliente no puede cambiarlo; dentro de una función definer el rol es el dueño de la función. No se usa ninguna variable de sesión, que un cliente podría fijar.
- `anon` no tiene `GRANT` en ninguna tabla, vista ni función, así que recibe "permission denied" antes de llegar a RLS.

## Archivos (Storage)

- **Bucket privado `vehicle-files`:** hasta 10 MB y tipos `image/jpeg`, `image/png`, `image/webp` y `application/pdf`.
- **Rutas,** una carpeta por vehículo:
  - `{vehicle_id}/circulation-card/{uuid}-{nombre}`
  - `{vehicle_id}/photos/{uuid}-{nombre}`
  - `{vehicle_id}/plate/{uuid}-{nombre}`
  - `{vehicle_id}/parts/{part_id}/{uuid}-{nombre}`
- **Políticas sobre `storage.objects`:**
  - Leer: `data.read`.
  - Subir: `files.upload`, con `is_valid_vehicle_file_path` (formato de la ruta, y vehículo y repuesto existentes).
  - Sobrescribir o mover un objeto: `files.delete`, porque destruye el contenido anterior. La app siempre sube a una ruta nueva: reemplazar es "objeto nuevo más cola".
  - Borrar: `files.delete`, **o** que la ruta ya esté en `storage_deletions`. Así el Operario termina un reemplazo (borra el archivo viejo que quedó en la cola) sin poder borrar otros archivos.
  - Borrar no exige que el vehículo exista, para poder limpiar los archivos de un vehículo ya borrado.
- **Nada entra a la cola sin un borrado o reemplazo legítimo:** solo la llenan los triggers; las rutas de fotos y adjuntos son inmutables; la tarjeta y la placa solo aceptan objetos ya subidos en la carpeta de su vehículo que no estén en la cola; y la API no puede insertar en ella.
- Los archivos se ven con URL firmadas de corta duración o descargándolos. El bucket no es público.

### Cómo se borran los archivos

SQL no puede borrar objetos de Storage, y una cascada de claves foráneas solo borra filas. Por eso:

1. **Los triggers encolan:** cuando una ruta deja de estar referenciada, se agrega a `public.storage_deletions`:
   - al borrar una foto o un adjunto;
   - al borrar un vehículo (tarjeta y placa);
   - al reemplazar o quitar la tarjeta o la placa.

   Como los triggers se disparan también en las cascadas, borrar un vehículo encola **todos** sus archivos: tarjeta, placa, fotos y adjuntos de sus repuestos.

2. **El adaptador vacía la cola de forma explícita** después de cada borrado o reemplazo, y también al iniciar sesión:
   - `select id, storage_path from storage_deletions`
   - `storage.from('vehicle-files').remove(paths)`
   - `delete from storage_deletions where id in (...)`
3. **Si Storage falla,** la ruta sigue en la cola y se reintenta la próxima vez. No quedan archivos huérfanos sin registro.
4. **Al subir,** el adaptador primero sube el archivo y después escribe la fila. Si la fila falla (por ejemplo, por el límite de fotos), borra el archivo recién subido.

## Datos de ejemplo (`supabase/seed.sql`)

- Es **solo para el proyecto de desarrollo**.
- Lo genera `apps/web/src/data/supabase/seed-sql.ts` a partir del seed del mock, así que el contenido es el mismo: Flota 1 con 19 vehículos, Flota 2 con 6, los mismos repuestos y mantenimientos y, desde la Fase A, 6 modelos de vehículo, 12 empleados con sus jefes (1 administrador, 2 compradores, 3 mecánicos y 6 pilotos, uno inactivo), las asignaciones de piloto con historial, 8 categorías, 6 unidades y 4 tipos de mantenimiento.
- Los catálogos se resuelven por su llave natural, nunca por un id fijo: cada vehículo busca su modelo por marca y modelo (sin distinguir mayúsculas) y cada empleado su rol por código. Así reutiliza los modelos que ya existan (por ejemplo, los que creó la migración al rellenar `model_id`) sin duplicarlos.
- Una prueba de Vitest falla si el archivo queda desactualizado. Para regenerarlo: `pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u`.
- Las fechas de repuestos y mantenimientos se escriben como `sv_today() ± N`, así que quedan relativas al día en que se carga.
- **Todos los vehículos llevan `is_demo = true`.** `delete_demo_vehicles()` los borra con sus repuestos, adjuntos, fotos y mantenimientos, y deja las flotas.
- Usa uuid fijos y `on conflict do nothing`: cargarlo dos veces no duplica nada, pero **sí vuelve a crear los vehículos de ejemplo que se hayan borrado**. Por eso se carga una sola vez.

## Pruebas

- **`pnpm test`** incluye `src/data/supabase/schema.test.ts`, `roles.test.ts` y `phase-a.test.ts` (Fase A: la matriz de las tablas, la vista y las funciones nuevas por rol y operación, la jerarquía sin ciclos, el vínculo de cuenta, las reglas y errores del proceso 6, la restricción de exclusión, el relleno de `model_id` desde datos con `brand` y `model`, y que las dos migraciones se pueden volver a correr).
  - Aplica todas las migraciones y el seed en **PGlite**, un PostgreSQL 17 compilado a WebAssembly, sin Docker ni red, con una simulación mínima de `auth` y `storage`.
  - Comprueba restricciones, triggers, funciones, vistas, RLS por rol y políticas de Storage.
- **`pnpm security:check`** prueba lo mismo contra el proyecto real de desarrollo, con usuarios de verdad (ver `docs/supabase-setup.md`).
