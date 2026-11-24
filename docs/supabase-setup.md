# Configurar Supabase (desarrollo)

Pasos para crear la base en el proyecto de desarrollo **TSGDEV** (ref `cwalmrmziihejidkksyh`). **Sin Docker**: nunca se usa `supabase start` ni la base local; todo va contra el proyecto en la nube. Corre los comandos desde la raíz del repositorio.

> **Siempre `--remote`.** La CLI apunta por defecto a la base **local**, que exige Docker. Todo comando que deba tocar TSGDEV (`db push`, `db push --dry-run`, `migration list`) lleva `--remote`, que usa el proyecto vinculado en el paso 2. `link` es solo remoto y `migration new` solo local, así que no lo llevan. `pnpm db:types` ya incluye `--remote=cwalmrmziihejidkksyh`.

> Nunca escribas contraseñas ni claves en archivos del repositorio. La contraseña de la base solo la escribes en tu terminal cuando la CLI la pide. La clave **service role** no se usa en ningún lado.

## 1. Instalar

```bash
pnpm install
pnpm supabase --version
```

La CLI viene como dependencia del proyecto (`supabase`), así que no hace falta instalarla aparte.

## 2. Iniciar sesión y vincular el proyecto

```bash
pnpm supabase login
pnpm supabase link --project-ref cwalmrmziihejidkksyh
```

`login` abre el navegador y guarda el token en tu computadora, fuera del repositorio. `link` te pide la **contraseña de la base de datos**: la de TSGDEV, la que se definió al crear el proyecto. Si no la recuerdas, se cambia en Project Settings → Database → Reset database password.

## 3. Revisar y aplicar las migraciones

```bash
pnpm supabase db push --dry-run --remote
pnpm supabase db push --include-seed --remote
```

- `--dry-run` muestra qué migraciones se aplicarían, sin tocar nada. Si ya no queda ninguna pendiente (por ejemplo, justo después de aplicarlas), responde `Remote database is up to date`: es lo esperado.
- `pnpm supabase migration list --remote` compara las migraciones locales con el historial de TSGDEV, sin cambiar nada.
- `--include-seed` aplica las migraciones y además carga `supabase/seed.sql` (Flota 1 y Flota 2 con sus vehículos de ejemplo). **Úsalo solo la primera vez.** En los siguientes cambios del esquema usa `pnpm supabase db push --remote` sin `--include-seed`, porque volver a cargar el seed vuelve a crear los vehículos de ejemplo que se hayan borrado. Para reponerlos a propósito, sigue "Reponer los vehículos de ejemplo", más abajo.

Para comprobarlo en el panel de Supabase:

- **Table Editor:** aparecen `profiles`, `fleets`, `vehicles`, `vehicle_photos`, `parts`, `part_attachments`, `maintenances` y `storage_deletions`, todas con **RLS enabled**.
- **Storage:** aparece el bucket privado `vehicle-files`.
- **Database → Functions:** aparecen `complete_maintenance`, `delete_demo_vehicles`, `demo_vehicle_count`, `is_fleet_admin` y las demás.

## 4. Desactivar el registro público (recomendado)

En **Authentication → Sign In / Providers**, desactiva **"Allow new users to sign up"**. Los usuarios los crea el administrador. Aunque alguien se registrara, entraría como `observer` inactivo y no vería nada.

## 5. Crear el primer administrador

1. **Authentication → Users → Add user → Create new user**: escribe el correo y una contraseña y marca **Auto Confirm User**. Al crearlo, la base le genera automáticamente una fila en `profiles` como `observer` **inactivo**.
2. **SQL Editor → New query**: cambia el correo y el nombre, y ejecuta:

   ```sql
   update public.profiles
   set role = 'fleet_admin', is_active = true, full_name = 'Nombre del administrador'
   where id = (select id from auth.users where email = 'admin@ejemplo.com');
   ```

3. Comprueba que quedó bien:

   ```sql
   select p.full_name, p.role, p.is_active, u.email
   from public.profiles p join auth.users u on u.id = p.id;
   ```

También se puede hacer desde **Table Editor → profiles**: editas la fila del usuario y pones `role = fleet_admin` e `is_active = true`.

## 6. Copiar la URL y la clave anon a la web

En **Project Settings → API Keys** (o **Data API**):

- **Project URL:** es `https://cwalmrmziihejidkksyh.supabase.co`.
- **Clave `anon` `public`:** está en la pestaña "Legacy API keys". También sirve la **publishable key** (`sb_publishable_...`).

Cópialas en `apps/web/.env.local`, que git ignora. Si no existe, créalo a partir de `.env.example`:

```bash
VITE_DATA_MODE=mock
VITE_SUPABASE_URL=https://cwalmrmziihejidkksyh.supabase.co
VITE_SUPABASE_ANON_KEY=pega-aqui-la-clave-anon
```

Deja `VITE_DATA_MODE=mock`: la web se conecta a Supabase en el siguiente prompt.

## 7. Prueba de seguridad

1. Crea dos usuarios de prueba más, igual que en el paso 5 (Add user y Auto Confirm User), y ajusta sus perfiles:

   ```sql
   -- Piloto activo:
   update public.profiles set role = 'driver', is_active = true, full_name = 'Piloto de prueba'
   where id = (select id from auth.users where email = 'piloto.prueba@ejemplo.com');

   -- Administrador inactivo:
   update public.profiles set role = 'fleet_admin', is_active = false, full_name = 'Admin inactivo de prueba'
   where id = (select id from auth.users where email = 'inactivo.prueba@ejemplo.com');
   ```

   Puedes usar el administrador del paso 5 como usuario `admin` de la prueba, o crear uno solo para las pruebas.

2. Copia `supabase/tests/security-check.env.example` a `supabase/tests/.env.security`, que git ignora, y llena la URL, la clave anon y los tres correos con sus contraseñas.
3. Ejecuta:

   ```bash
   pnpm security:check
   ```

   El script inicia sesión con los tres usuarios y como `anon`, y muestra una lista con `OK` o `FALLA` por cada comprobación.

   - **Comprobación previa, antes de cualquier cambio:** los tres correos deben ser distintos, y cada cuenta lee su propio perfil con su sesión. El administrador debe ser `fleet_admin` activo, el piloto `driver` activo y el inactivo `fleet_admin` con `is_active = false`; además, `is_fleet_admin()` debe dar `true` solo al administrador. Si algo no coincide, el script **se detiene sin tocar nada** (código 2) y dice qué cuenta corregir.
   - **Solo objetos temporales:** el administrador crea una flota, vehículos, un repuesto, un mantenimiento y archivos temporales, con el nombre `Seguridad XXXXX`. Para cada rol crea un vehículo señuelo, un archivo señuelo y un **vehículo canario de ejemplo** (`is_demo = true`). Los casos negativos solo apuntan a esos objetos y al perfil del propio usuario de prueba (`anon` apunta al perfil del usuario inactivo de prueba). `delete_demo_vehicles()` se llama de verdad: si el canario desaparece, la función funcionó sin permiso.
   - **Después de cada rol** el administrador comprueba que todo siga igual. Si algo cambió, lo marca como **FALLA GRAVE** y dice cómo repararlo: si se borró el canario, hay que reponer los vehículos de ejemplo (sección siguiente); si cambió un perfil, imprime el `update` exacto para restaurarlo en el SQL Editor.
   - **Al final** borra todo lo temporal, también de Storage, y lo comprueba con `list()`. Nunca usa `download()`, porque el CDN puede seguir entregando un archivo ya borrado. Si algo no se pudo borrar, lo lista para borrarlo desde el panel.
   - Termina con código 1 si alguna comprobación falla, y con 2 si se detuvo en la comprobación previa.

## Reponer los vehículos de ejemplo

`supabase/seed.sql` es idempotente: usa uuid fijos y `on conflict do nothing`, así que cargarlo otra vez **no duplica** los vehículos, repuestos ni mantenimientos que ya existen; solo vuelve a crear los que faltan. Las fechas se calculan desde el día en que se carga (`sv_today()`).

1. En el **SQL Editor**, revisa el estado:

   ```sql
   select id, name from public.fleets order by id;
   -- Deben aparecer 10000000-0000-4000-8000-000000000001 (Flota 1)
   -- y 10000000-0000-4000-8000-000000000002 (Flota 2).

   select
     (select count(*) from public.vehicles)     as vehiculos,
     (select count(*) from public.parts)        as repuestos,
     (select count(*) from public.maintenances) as mantenimientos;
   -- Para una reposición completa, los tres deben ser 0.
   ```

2. Si todo coincide, abre `supabase/seed.sql`, copia **todo** su contenido en el SQL Editor y ejecútalo. Trae su propio `begin` / `commit`: se carga completo o no se carga nada.
3. Comprueba: `select count(*) from public.vehicles where is_demo;` debe dar 25.

Advertencias:

- **No uses `pnpm supabase db push --include-seed --remote`** para esto. La CLI recuerda que el seed ya se cargó y puede no volver a ejecutarlo, y además mezcla cambios del esquema con datos.
- **Si los ids de las flotas no son `…0001` y `…0002`** (por ejemplo, si se borraron y se crearon de nuevo desde la app), el seed crearía **otra "Flota 1" y otra "Flota 2"** con los ids del seed, porque el nombre de la flota no es único, y los 25 vehículos quedarían en esas flotas duplicadas. En ese caso no lo cargues y pide ayuda.
- Lo que sí se respeta: el nombre, el dueño y la descripción de las flotas existentes no cambian, y si ya existe un vehículo con la misma placa o el mismo código interno, ese vehículo de ejemplo se omite.

## 8. Generar los tipos de TypeScript

Después de cada cambio del esquema:

```bash
pnpm db:types
```

Equivale a `pnpm supabase gen types --lang typescript --schema public --remote=cwalmrmziihejidkksyh` y escribe el resultado en `apps/web/src/types/database.ts`, ya formateado. Usa la sesión del paso 2.

## Cambios futuros del esquema

1. Crea una migración nueva con fecha en `supabase/migrations/` (`pnpm supabase migration new nombre_en_ingles`). Nunca edites una migración ya aplicada.
2. En cada tabla nueva: activa RLS, da GRANT solo a `authenticated` y agrega sus políticas.
3. `pnpm test`: la prueba con PGlite aplica todas las migraciones.
4. `pnpm supabase db push --dry-run --remote` y después `pnpm supabase db push --remote`. Al terminar, otro `--dry-run --remote` responde `Remote database is up to date`.
5. `pnpm db:types` y `pnpm security:check`.
