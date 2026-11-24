# Modelo de datos (Supabase)

Esquema de la base del proyecto de desarrollo **TSGDEV**. Las migraciones están en `supabase/migrations/`, en orden por fecha:

| Migración                                   | Contenido                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `20261124120000_base_profiles.sql`          | Funciones base (`set_updated_at`, `normalize_code`, `sv_today`), `profiles` e `is_fleet_admin()` |
| `20261124120100_fleet_tables.sql`           | Flotas, vehículos, fotos, repuestos, adjuntos, mantenimientos y la cola `storage_deletions`      |
| `20261124120200_functions_views.sql`        | Funciones RPC y vistas                                                                           |
| `20261124120300_storage_vehicle_files.sql`  | Bucket `vehicle-files` y sus políticas                                                           |
| `20261124130000_revoke_rls_auto_enable.sql` | Quita a la API el permiso sobre `rls_auto_enable()`, función de Supabase (si existe)             |

La web todavía corre en modo mock. El adaptador `src/data/supabase` usará este esquema en el siguiente prompt.

## Diagrama

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "tiene"
  FLEETS ||--o{ VEHICLES : "restrict"
  VEHICLES ||--o{ VEHICLE_PHOTOS : "cascade"
  VEHICLES ||--o{ PARTS : "cascade"
  PARTS ||--o{ PART_ATTACHMENTS : "cascade"
  VEHICLES ||--o{ MAINTENANCES : "cascade"

  PROFILES {
    uuid id PK "= auth.users.id"
    text full_name
    text role "fleet_admin | operations | driver | observer"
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
    text brand
    text model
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
```

Todas las tablas tienen `id uuid`, `created_at` y `updated_at`, que mantiene el trigger `set_updated_at`. La excepción es `storage_deletions`: es una cola en la que solo se agrega y se borra, así que no lleva `updated_at`.

## Tablas y reglas

**profiles**

- Hay una fila por usuario de Auth, y se borra con él.
- Al crear un usuario, el trigger `on_auth_user_created` le crea el perfil como `observer` e **inactivo**, para que nadie entre con permisos por accidente.
- Un administrador cambia el rol y `is_active`. El primer administrador se activa a mano (ver `docs/supabase-setup.md`).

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
  - La ruta debe estar dentro de la carpeta del propio vehículo.
  - La placa solo admite imágenes.

**vehicle_photos**

- Hasta **12 fotos** por vehículo: el trigger lanza `photo_limit`, que se traduce a `PhotoLimitError`, y bloquea el vehículo para contar las subidas en paralelo de a una.
- **La primera foto queda como principal automáticamente.**
- El índice único parcial `(vehicle_id) WHERE is_primary` garantiza **una sola principal**.
- La ruta debe estar en `{vehicle_id}/photos/`.

**parts**

- `quantity numeric(10,2)` mayor que 0, para admitir medidas como 4.5 litros.
- `unit_cost numeric(12,2)` opcional y de 0 o más.
- `purchase_date` opcional.
- El nombre y "dónde se compró" son obligatorios.

**part_attachments**

- `kind` es `invoice`, `photo` u `other`.
- La ruta debe estar en `{vehicle_id}/parts/{part_id}/`.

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

**Índices**

- `vehicles(fleet_id)`, `vehicles(plate)` y `vehicles(internal_code)` (únicos).
- `vehicle_photos(vehicle_id, created_at)`, `parts(vehicle_id, purchase_date)` y `part_attachments(part_id)`.
- `maintenances(vehicle_id)`, `maintenances(series_id)` y `maintenances(scheduled_on) WHERE status = 'scheduled'`.

## Funciones

Todas fijan `search_path`. Ningún rol `anon` ni `PUBLIC` puede ejecutarlas; las que usa la API se conceden solo a `authenticated`.

| Función                                                                                                      | Tipo                     | Qué hace                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `is_fleet_admin()`                                                                                           | security definer, stable | Devuelve si el usuario de la sesión tiene un perfil `fleet_admin` **activo**. Es la única condición de todas las políticas. Es definer para leer `profiles` sin pasar por sus propias políticas.                                                                                                                                                                         |
| `sv_today()`                                                                                                 | stable                   | La fecha de hoy en `America/El_Salvador`.                                                                                                                                                                                                                                                                                                                                |
| `complete_maintenance(p_maintenance_id, p_completed_on, p_mileage_km, p_cost, p_notes, p_next_scheduled_on)` | security invoker         | Una sola transacción: marca como hecho; si se repite y llega una fecha, crea el siguiente (misma serie, título, descripción y repetición, sin notas); sube el odómetro si el kilometraje es mayor. Devuelve `{ maintenance_id, next_id, odometer: { previous_km, new_km } \| null }`. La fecha del siguiente la calcula la app (regla de meses calendario, decisión 41). |
| `set_primary_vehicle_photo(p_photo_id)`                                                                      | security invoker         | Cambia la foto principal sin violar el índice único.                                                                                                                                                                                                                                                                                                                     |
| `remove_vehicle_photo(p_photo_id)`                                                                           | security invoker         | Borra la foto. Si era la principal, pasa a serlo la más antigua que quede. Devuelve la ruta del archivo.                                                                                                                                                                                                                                                                 |
| `delete_demo_vehicles()`                                                                                     | security invoker         | Borra los vehículos con `is_demo = true`, con su cascada, y devuelve cuántos borró. Sus archivos van a la cola. No toca las flotas.                                                                                                                                                                                                                                      |
| `demo_vehicle_count()`                                                                                       | security invoker         | Cuántos vehículos de ejemplo quedan, para mostrar u ocultar el botón "Borrar vehículos de ejemplo".                                                                                                                                                                                                                                                                      |
| `is_valid_vehicle_file_path(name)`                                                                           | security invoker         | Valida la ruta de un archivo del bucket (usada por las políticas de Storage).                                                                                                                                                                                                                                                                                            |

Las funciones RPC son **security invoker**: corren con los permisos de quien llama, así que RLS sigue aplicando. Además, empiezan con `assert_fleet_admin()`, que lanza `42501 not_authorized` si quien llama no es un administrador activo. Así, un rol sin acceso recibe un error claro en vez de un resultado vacío.

Códigos de error que verá el adaptador:

| Código                                  | Situación                            |
| --------------------------------------- | ------------------------------------ |
| `42501`                                 | Sin permiso                          |
| `23505`                                 | Placa o código duplicado             |
| `23503`                                 | Flota con vehículos                  |
| `23514`                                 | Violación de un `CHECK`              |
| `P0001` con `photo_limit`               | Más de 12 fotos                      |
| `P0001` con `maintenance_not_scheduled` | Mantenimiento que no está programado |
| `P0002`                                 | No encontrado                        |
| `22023` con `completed_on_in_future`    | Fecha realizada en el futuro         |

## Vistas

Las tres usan `security_invoker = true`: leen las tablas con los permisos y el RLS de quien consulta. "Hoy" es `sv_today()`.

- **`fleets_with_stats`:** las flotas con `vehicle_count`, para `listWithStats`.
- **`vehicle_next_maintenance`:** el mantenimiento programado más cercano de cada vehículo, con `fleet_id`, `title`, `scheduled_on`, `days_until` y `state`:
  - `overdue`: antes de hoy.
  - `due_soon`: de hoy a 15 días.
  - `upcoming`: después.

  Sirve para la columna "Próximo mantenimiento" y para el filtro de vencidos.

- **`fleet_maintenance_alerts`:** por flota, `overdue_count` y `due_soon_count`. Cuenta **mantenimientos**, no vehículos (decisión 45).

## Seguridad (RLS)

Reglas del proyecto, que se cumplen en cada migración: **RLS activado en toda tabla**, privilegios explícitos **solo para `authenticated`** y **nada para `anon`**. Esto es necesario porque TSGDEV se creó sin acceso automático de la API ni RLS automático.

| Tabla                                                                               | `fleet_admin` activo                   | Otros roles e inactivos            | `anon`           |
| ----------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------- | ---------------- |
| `profiles`                                                                          | Leer, crear, editar y borrar todos     | Leer **solo su propio** perfil     | Permiso denegado |
| `fleets`, `vehicles`, `vehicle_photos`, `parts`, `part_attachments`, `maintenances` | Todo                                   | Nada (0 filas; escribir falla)     | Permiso denegado |
| `storage_deletions`                                                                 | Leer y borrar (la llenan los triggers) | Nada                               | Permiso denegado |
| Vistas                                                                              | Leer                                   | 0 filas (por el RLS de las tablas) | Permiso denegado |
| Funciones RPC                                                                       | Ejecutar                               | `42501 not_authorized`             | Permiso denegado |

- Cada tabla tiene una política por operación (`select`, `insert`, `update` y `delete`) con `(select public.is_fleet_admin())`. El `select` envolvente hace que Postgres la evalúe una vez por consulta y no por fila.
- Los roles `operations`, `driver` y `observer` existen, pero todavía no tienen permisos. Se agregarán con sus pantallas (pilotos, reportes).
- `anon` no tiene `GRANT` en ninguna tabla, vista ni función, así que recibe "permission denied" antes de llegar a RLS.

## Archivos (Storage)

- **Bucket privado `vehicle-files`:** hasta 10 MB y tipos `image/jpeg`, `image/png`, `image/webp` y `application/pdf`.
- **Rutas,** una carpeta por vehículo:
  - `{vehicle_id}/circulation-card/{uuid}-{nombre}`
  - `{vehicle_id}/photos/{uuid}-{nombre}`
  - `{vehicle_id}/plate/{uuid}-{nombre}`
  - `{vehicle_id}/parts/{part_id}/{uuid}-{nombre}`
- **Políticas sobre `storage.objects`:** leer, subir, reemplazar y borrar, todo solo para un `fleet_admin` activo.
  - Al subir o reemplazar, `is_valid_vehicle_file_path` exige que la ruta tenga ese formato y que el vehículo (y el repuesto) existan.
  - Borrar **no** exige que el vehículo exista, para poder limpiar los archivos de un vehículo ya borrado.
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
- Lo genera `apps/web/src/data/supabase/seed-sql.ts` a partir del seed del mock, así que el contenido es el mismo: Flota 1 con 19 vehículos, Flota 2 con 6, y los mismos repuestos y mantenimientos.
- Una prueba de Vitest falla si el archivo queda desactualizado. Para regenerarlo: `pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u`.
- Las fechas de repuestos y mantenimientos se escriben como `sv_today() ± N`, así que quedan relativas al día en que se carga.
- **Todos los vehículos llevan `is_demo = true`.** `delete_demo_vehicles()` los borra con sus repuestos, adjuntos, fotos y mantenimientos, y deja las flotas.
- Usa uuid fijos y `on conflict do nothing`: cargarlo dos veces no duplica nada, pero **sí vuelve a crear los vehículos de ejemplo que se hayan borrado**. Por eso se carga una sola vez.

## Pruebas

- **`pnpm test`** incluye `src/data/supabase/schema.test.ts`.
  - Aplica todas las migraciones y el seed en **PGlite**, un PostgreSQL 17 compilado a WebAssembly, sin Docker ni red, con una simulación mínima de `auth` y `storage`.
  - Comprueba restricciones, triggers, funciones, vistas, RLS por rol y políticas de Storage.
- **`pnpm security:check`** prueba lo mismo contra el proyecto real de desarrollo, con usuarios de verdad (ver `docs/supabase-setup.md`).
