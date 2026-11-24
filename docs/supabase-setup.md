# Configurar Supabase (desarrollo)

Pasos para crear la base en el proyecto de desarrollo **TSGDEV** (ref `cwalmrmziihejidkksyh`). **Sin Docker**: nunca se usa `supabase start` ni la base local; todo va contra el proyecto en la nube. Corre los comandos desde la raíz del repositorio.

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
pnpm supabase db push --dry-run
pnpm supabase db push --include-seed
```

- `--dry-run` muestra qué migraciones se aplicarían, sin tocar nada.
- `--include-seed` aplica las migraciones y además carga `supabase/seed.sql` (Flota 1 y Flota 2 con sus vehículos de ejemplo). **Úsalo solo la primera vez.** En los siguientes cambios del esquema usa `pnpm supabase db push` sin `--include-seed`, porque volver a cargar el seed vuelve a crear los vehículos de ejemplo que se hayan borrado.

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

   El script inicia sesión con los tres usuarios y como `anon`, y muestra una lista con `OK` o `FALLA` por cada comprobación. Termina con error si alguna falla.

   El administrador crea una flota, un vehículo, un repuesto, un mantenimiento y un archivo temporales, y los borra al final, también de Storage. **No toca los datos de ejemplo.**

## 8. Generar los tipos de TypeScript

Después de cada cambio del esquema:

```bash
pnpm db:types
```

Equivale a `pnpm supabase gen types typescript --project-id cwalmrmziihejidkksyh --schema public` y escribe el resultado en `apps/web/src/types/database.ts`, ya formateado. Usa la sesión del paso 2.

## Cambios futuros del esquema

1. Crea una migración nueva con fecha en `supabase/migrations/` (`pnpm supabase migration new nombre_en_ingles`). Nunca edites una migración ya aplicada.
2. En cada tabla nueva: activa RLS, da GRANT solo a `authenticated` y agrega sus políticas.
3. `pnpm test`: la prueba con PGlite aplica todas las migraciones.
4. `pnpm supabase db push --dry-run` y después `pnpm supabase db push`.
5. `pnpm db:types` y `pnpm security:check`.
