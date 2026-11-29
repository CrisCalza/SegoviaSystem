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

El SQL Editor corre como dueño de la base, así que puede escribir `profiles` aunque la API ya no deje hacerlo (desde la migración de roles, los cambios de rol y de estado solo pasan por `assign_role` y `set_user_active`, desde la pantalla Usuarios). Después de este primer administrador, **las demás cuentas se activan y reciben rol desde la app**: se crean en **Authentication → Users**, nacen como `observer` inactivo y el Admin las activa en Usuarios.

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

Deja `VITE_DATA_MODE=mock`: los datos (flotas, vehículos y archivos) se conectan a Supabase en la fase siguiente.

Para probar el **inicio de sesión real** con los roles de TSGDEV, agrega `VITE_AUTH_MODE=supabase` y reinicia `pnpm dev`. Entonces:

- El login usa Supabase Auth (correo y contraseña de **Authentication → Users**) y lee el perfil propio y `my_capabilities()`.
- Las cuentas inactivas o con un rol reservado (`driver`, `observer`) reciben "acceso denegado" en el mismo login.
- Los datos siguen siendo los de ejemplo, pero con los permisos del rol con el que entraste.
- La pantalla **Usuarios** (solo Admin) usa `list_users`, `assign_role` y `set_user_active` de TSGDEV: los cambios ahí **sí** son reales.

Sin esa variable (o con `VITE_AUTH_MODE=mock`) se usan las cuentas de ejemplo `admin`, `jefatura`, `operario`, `piloto` e `inactivo` `@demo.segovia`, con la contraseña `demo1234`.

## 7. Prueba de seguridad

### Cuentas de prueba

La prueba usa cinco cuentas, todas distintas. Créalas igual que en el paso 5 (**Add user** y **Auto Confirm User**) y ajusta sus perfiles en el **SQL Editor**:

| Variable          | Rol y estado                                                 |
| ----------------- | ------------------------------------------------------------ |
| `TEST_ADMIN_*`    | `fleet_admin` activo (puede ser el administrador del paso 5) |
| `TEST_MANAGER_*`  | `manager` (Jefatura) activo                                  |
| `TEST_OPERATOR_*` | `operator` (Operario) activo                                 |
| `TEST_DRIVER_*`   | `driver` activo (rol reservado)                              |
| `TEST_INACTIVE_*` | `fleet_admin` con `is_active = false`                        |

Las cuentas `jefatura.prueba@simov.io` y `operario.prueba@simov.io` ya existen en el panel, sin rol. **Después de aplicar la migración de roles**, dales su rol con:

```sql
-- Jefatura de prueba:
update public.profiles set role = 'manager', is_active = true, full_name = 'Jefatura de prueba'
where id = (select id from auth.users where email = 'jefatura.prueba@simov.io');

-- Operario de prueba:
update public.profiles set role = 'operator', is_active = true, full_name = 'Operario de prueba'
where id = (select id from auth.users where email = 'operario.prueba@simov.io');

-- Comprobación:
select u.email, p.role, p.is_active
from public.profiles p join auth.users u on u.id = p.id
where u.email in ('jefatura.prueba@simov.io', 'operario.prueba@simov.io');
```

Si todavía no existen el piloto y el administrador inactivo:

```sql
-- Piloto activo:
update public.profiles set role = 'driver', is_active = true, full_name = 'Piloto de prueba'
where id = (select id from auth.users where email = 'piloto.prueba@ejemplo.com');

-- Administrador inactivo:
update public.profiles set role = 'fleet_admin', is_active = false, full_name = 'Admin inactivo de prueba'
where id = (select id from auth.users where email = 'inactivo.prueba@ejemplo.com');
```

### Correr la prueba

1. Copia `supabase/tests/security-check.env.example` a `supabase/tests/.env.security`, que git ignora, y llena la URL, la clave anon y los cinco correos con sus contraseñas. Si ya tenías el archivo, agrega `TEST_MANAGER_EMAIL`, `TEST_MANAGER_PASSWORD`, `TEST_OPERATOR_EMAIL` y `TEST_OPERATOR_PASSWORD`.
2. Ejecuta:

   ```bash
   pnpm security:check
   ```

   El script inicia sesión con las cinco cuentas y como `anon`, y muestra una lista con `OK` o `FALLA` por cada comprobación.

   - **Comprobación previa, antes de cualquier cambio:** los cinco correos deben ser distintos, y cada cuenta lee su propio perfil y `my_capabilities()` con su sesión. Rol y estado deben ser los de la tabla de arriba, y las capacidades se comparan **por nombre** con `supabase/tests/expected-capabilities.json` (hoy: 17 el Admin, 14 la Jefatura, 6 el Operario; ninguna el piloto ni el inactivo). Si algo no coincide, el script **se detiene sin tocar nada** (código 2), dice qué cuenta corregir y, para las capacidades, cuáles **faltan** y cuáles **sobran**.

     `expected-capabilities.json` es la única lista esperada. La prueba de PGlite (`roles.test.ts`) exige que coincida con lo que dejan las migraciones en `role_capabilities` y con `apps/web/src/domain/permissions.ts`. **Cada fase que agregue o cambie capacidades actualiza ese archivo junto con su migración y `permissions.ts`**; si se olvida, `pnpm test` falla.

   - **Solo objetos temporales:** el administrador crea flotas, vehículos, repuestos, adjuntos, mantenimientos y archivos temporales con el nombre `Seguridad XXXXX`. Para cada rol crea su propio juego: un vehículo con tarjeta, foto, repuesto, adjunto y mantenimientos; otro vehículo con su tarjeta; un vehículo y una flota que se pueden borrar; un archivo suelto; y un **vehículo canario de ejemplo** (`is_demo = true`). Nunca toca los datos de ejemplo. `delete_demo_vehicles()` se llama de verdad: si el canario desaparece, la función funcionó sin permiso.
   - **Jefatura y Operario:** un caso por cada celda de la matriz (flotas, vehículos, odómetro, repuestos, adjuntos, fotos, tarjeta, mantenimientos, Storage, datos de ejemplo y usuarios), con lo permitido y lo denegado para cada rol. Además, los intentos del Operario de cambiar `storage_path` de una foto o un adjunto, de apuntar la tarjeta a un archivo de otro vehículo, de borrar ese archivo ajeno o de agregar rutas a la cola. Todos deben fallar. El reemplazo de la tarjeta por el Operario sí debe funcionar, y también borrar el archivo viejo que quedó en la cola.
   - **Usuarios:** Jefatura, Operario, piloto e inactivo reciben "denegado" en `list_users`, `assign_role` y `set_user_active`. El Admin hace ida y vuelta de `assign_role` sobre la **cuenta inactiva** de prueba y comprueba el registro en `role_changes`. En un bloque `finally` le devuelve su rol y su estado originales, lo comprueba y, si no pudo, imprime el `update` exacto para hacerlo a mano.
   - **Después de cada rol** el administrador comprueba que lo que debía sobrevivir siga igual. Si algo cambió con una llamada que debía fallar, lo marca como **FALLA GRAVE** y dice cómo repararlo: si se borró el canario, hay que reponer los vehículos de ejemplo (sección siguiente); si cambió un perfil, intenta restaurarlo con las funciones e imprime el `update` exacto para el SQL Editor.
   - **Fase A (empleados, catálogos y pilotos):** el Admin crea un modelo de vehículo, dos pilotos y un mecánico temporales (todos con "Seguridad <código de la corrida>" en el nombre), asigna un piloto al vehículo temporal con `assign_vehicle_driver` y comprueba los errores `invalid_driver`, `invalid_date` (fecha futura) y `already_assigned`, y que no se puede insertar en `vehicle_drivers` sin la función. Para Jefatura y Operario, un caso por celda: leer las tablas y la vista nuevas; crear, editar y borrar en cada catálogo (`catalogs.manage`); crear, editar y borrar empleados (`employees.manage`); vincular una cuenta (solo `users.manage`: ambos deben fallar); escribir directo en `vehicle_drivers` o en `employee_roles` (nadie); `assign_vehicle_driver`, `end_vehicle_driver` y cambiar el modelo de un vehículo (`vehicles.edit`). Anon, piloto e inactivo no leen ni escriben nada de esto. Después de cada rol, el Admin comprueba que su asignación sigue intacta.
   - **Admin:** además de crear lo temporal, marca una foto como principal (`set_primary_vehicle_photo`) y completa un mantenimiento con `complete_maintenance`. Comprueba que se cree el siguiente y que el odómetro del vehículo suba al kilometraje indicado.
   - **Fechas:** "hoy" es siempre el día en El Salvador (`supabase/tests/sv-date.mjs`), igual que `sv_today()` en la base. Con la fecha UTC, una corrida después de las 18:00 mandaba la fecha de mañana y `complete_maintenance` respondía `completed_on_in_future`.
   - **Al final** borra todo lo temporal, también de Storage, y lo comprueba con `list()`. Nunca usa `download()`, porque el CDN puede seguir entregando un archivo ya borrado.
     - El script lleva la cuenta de cada fila temporal que crea en `fleets`, `vehicles`, `employees` y los cuatro catálogos, y de las que un caso permitido borró a propósito. Cada línea "borrar … temporales" dice cuántas se crearon, cuántas borraron los casos, cuántas borró la limpieza de las que debía y cuántas quedan.
     - Es **FALLA** si borra menos de las que debía, si alguna ya no estaba antes de la limpieza o si alguna queda. En los tres casos lista los identificadores con su nombre, que siempre lleva "Seguridad <código de la corrida>" o el código `S<código>…` del vehículo.
     - También comprueba que no queden fotos, repuestos, mantenimientos ni asignaciones de los vehículos temporales.
   - **Estado de la base:** al final imprime una tabla con los conteos de `fleets`, `employees`, `vehicle_models`, `vehicles`, `vehicle_drivers`, `maintenances`, `parts`, `storage_deletions` y los archivos del bucket.
     - Mide dos veces: al inicio, después de la comprobación previa y antes del primer cambio, y al final, después de la limpieza. Cada fila es **OK** si los dos conteos coinciden y **FALLA** si no; así la corrida demuestra que dejó la base como estaba.
     - Si alguien usa TSGDEV mientras corre la prueba, los conteos pueden cambiar por esa razón.
   - Termina con código 1 si alguna comprobación falla, y con 2 si se detuvo en la comprobación previa.
   - **Antes de la comprobación previa no escribe nada.** Solo valida la configuración, inicia sesión con las cinco cuentas (Supabase Auth anota la hora del último inicio de sesión) y lee perfiles y capacidades. El primer cambio es la flota temporal del Admin, después de la comprobación previa.

### Autocomprobación sin red (`--self-check`)

```bash
pnpm security:check --self-check
```

Carga `supabase/tests/.env.security`, comprueba que estén todas las variables, que `SUPABASE_URL` sea una URL `https://` y que los cinco correos sean distintos. También valida la forma de `expected-capabilities.json`: los seis roles, ni roles desconocidos ni capacidades repetidas, y nombres como `vehicles.edit`. Termina con código 0 y el número de capacidades por rol. **No crea ningún cliente de Supabase**: no hace llamadas de red ni escrituras. Termina con 2 si algo falla.

`pnpm test` corre el mismo modo con credenciales ficticias (`apps/web/tests/node/security-check-script.test.ts`). Bloquea `fetch` y los sockets, y prohíbe escribir archivos con `node --permission`. Así, un error al cargar el script, como el `const URL` que tapaba la clase global `URL`, sale en el CI y no contra TSGDEV.

## Migraciones de la ejecución completa (conexión y Fases B a E)

Los grupos de migraciones, sus comandos en orden y las consultas para comparar lo aplicado con lo escrito están en `docs/ejecucion-final.md`. `pnpm security:check` y `pnpm test:supabase` detectan qué fases están aplicadas (con una consulta GET: una petición HEAD no distingue una tabla ausente) y marcan "n/a" lo que no existe. `20261128900000_drop_legacy_parts` va al final de todo.

**Cómo se aplicaron (2026-11-28):** las 14 migraciones de la corrida (de `20261127120000` a `20261128900000`) se aplicaron **juntas, en un solo push, sin la prueba intermedia** prevista después de cada grupo. TSGDEV quedó con las 20 migraciones del repositorio. La primera corrida de `pnpm security:check` se interrumpió en la sección del Admin por un error del propio script (detectaba `parts_legacy`, que ya no existía), así que los permisos de las fases B a E no se verificaron para Jefatura, Operario, anon, piloto ni inactivo. Por eso, **la prueba de seguridad completa (todas las secciones y todos los roles, sin "secciones que no se completaron") es el control de cierre** de la ejecución: hasta que pase así, las fases B a E siguen en Parcial (decisión 197).

Después de la Fase B, `supabase/seed.sql` carga además 40 repuestos con sus modelos compatibles, 3 proveedores con 2 sucursales, 6 vendedores con su rotación y la lista de precios de cada proveedor. Correrlo de nuevo no duplica nada (`on conflict do nothing`).

**Limpieza y restos (decisiones 198 y 199).** Las dos pruebas limpian en este orden: documentos (órdenes de trabajo, diagnósticos, compras), vehículos, fase B, personas, catálogos y flotas. Reintentan una vez lo que falle. Si queda algo, imprimen un bloque SQL listo para el SQL Editor: comprueba que lo ajeno a la prueba sigue intacto y luego borra en el mismo orden. Al empezar, si encuentran restos de una corrida anterior ("Seguridad …" o "Contrato …"), se detienen sin crear nada e imprimen ese SQL.

## 7b. Contrato de repositorios contra TSGDEV (`pnpm test:supabase`)

Corre en TSGDEV los mismos casos que el CI corre contra la capa de ejemplo (`apps/web/src/data/contract`), a través de los adaptadores de Supabase de la web. Usa las cinco cuentas de `supabase/tests/.env.security` (las mismas de `pnpm security:check`). Nunca corre en el CI.

```bash
pnpm test:supabase --self-check   # sin red: configuración, capacidades esperadas y archivos
pnpm test:supabase                # contra TSGDEV
```

- Comprobación previa de las cinco cuentas antes de escribir nada.
- Solo trabaja con objetos que crea, con el sufijo de la corrida ("Contrato <RUN> ..."); nunca con datos de ejemplo.
- Imprime la tabla de estado (conteos al inicio y al final de flotas, empleados, catálogos, vehículos, fotos, asignaciones, mantenimientos, cola y archivos del bucket).
- La limpieza borra exactamente lo que crearon los casos. Si una corrida se interrumpe, `supabase/tests/.contract-ledger.json` queda; la siguiente imprime el SQL para borrar los restos y los limpia antes de empezar.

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

## Recargar los datos de ejemplo después de la Fase A

La migración `20261125140100_vehicles_model_and_drivers.sql` rellena `vehicles.model_id` de los 25 vehículos de ejemplo que ya existen (crea un modelo por cada par de marca y modelo distinto) y borra `brand` y `model`. El seed nuevo trae 6 modelos, 12 empleados, las asignaciones de piloto y los catálogos, y cambia la marca y el modelo de algunos vehículos de ejemplo. Como los vehículos ya existen con sus uuid fijos, cargar el seed encima **no** los cambiaría (`on conflict do nothing`). El camino seguro es borrar antes los vehículos de ejemplo y cargar el seed completo:

1. **Solo lectura.** En el SQL Editor, comprueba que no hay datos reales y que las flotas son las del seed:

   ```sql
   select (select count(*) from public.vehicles where not is_demo) as vehiculos_reales,
          (select count(*) from public.vehicles where is_demo)     as vehiculos_ejemplo,
          (select count(*) from public.employees)                  as empleados,
          (select count(*) from public.vehicle_models)             as modelos;
   -- vehiculos_reales debe ser 0. Si no, detente: el borrado de abajo no los toca,
   -- pero el seed podría chocar con sus placas o códigos.

   select id, name from public.fleets order by id;
   -- Deben aparecer 10000000-0000-4000-8000-000000000001 (Flota 1)
   -- y 10000000-0000-4000-8000-000000000002 (Flota 2).
   ```

2. **Borrar los vehículos de ejemplo** (con su cascada: fotos, repuestos, adjuntos, mantenimientos y asignaciones de piloto; los archivos que tuvieran quedan en la cola `storage_deletions`):

   ```sql
   delete from public.vehicles where is_demo;
   ```

   `delete_demo_vehicles()` no sirve aquí: exige `demo.delete` y en el SQL Editor no hay usuario de la app.

3. **Cargar el seed:** abre `supabase/seed.sql`, copia **todo** su contenido en el SQL Editor y ejecútalo. Trae su propio `begin` / `commit`. No duplica modelos: cada vehículo busca su modelo por marca y modelo, sin distinguir mayúsculas, y reutiliza los que creó la migración; los empleados buscan su rol por código.

4. **Comprobar:**

   ```sql
   select (select count(*) from public.vehicles where is_demo)                     as vehiculos,       -- 25
          (select count(*) from public.employees)                                  as empleados,       -- 12 (más los que hayas creado)
          (select count(*) from public.vehicle_drivers)                            as asignaciones,
          (select count(*) from public.vehicle_current_driver)                     as pilotos_vigentes,
          (select count(*) from public.part_categories)                            as categorias,      -- 8
          (select count(*) from public.units_of_measure)                           as unidades,        -- 6
          (select count(*) from public.maintenance_types)                          as tipos;           -- 4
   ```

5. **Opcional:** la migración pudo dejar modelos que ya ningún vehículo usa (los pares viejos que el seed nuevo no trae). Revísalos y, si son solo de ejemplo, bórralos:

   ```sql
   select m.brand, m.model from public.vehicle_models m
   where not exists (select 1 from public.vehicles v where v.model_id = m.id);

   delete from public.vehicle_models m
   where not exists (select 1 from public.vehicles v where v.model_id = m.id);
   ```

## 8. Generar los tipos de TypeScript

Después de cada cambio del esquema:

```bash
pnpm db:types
```

Equivale a `pnpm supabase gen types --lang typescript --schema public --remote=cwalmrmziihejidkksyh` y escribe el resultado en `apps/web/src/types/database.ts`, ya formateado. Usa la sesión del paso 2.

## Cambios futuros del esquema

La extensión `btree_gist` (restricción de exclusión de `vehicle_drivers`) se instala en el esquema `extensions`, como todas las de Supabase; la migración de la Fase A la crea si falta.

1. Crea una migración nueva con fecha en `supabase/migrations/` (`pnpm supabase migration new nombre_en_ingles`). Nunca edites ni renombres una migración ya aplicada.
   - **Versión mínima: `20261129000000`.** `20261128900000_drop_legacy_parts` ya está aplicada con una hora inválida (las "90" horas se eligieron para que quedara última); toda migración nueva debe tener una versión mayor. Una creada el 2026-11-28 con la hora real (`20261128…`) quedaría **antes** que ella y la CLI la rechazaría por estar fuera de orden: renómbrala a `20261129000000` o mayor antes de su primer push. `tests/node/migration-versions.test.ts` lo comprueba (decisión 196).
2. En cada tabla nueva: activa RLS, da GRANT solo a `authenticated` y agrega sus políticas.
3. `pnpm test`: la prueba con PGlite aplica todas las migraciones.
4. Cuando la fase terminó de escribirse (nunca mientras se escribe): `pnpm supabase migration list --remote` para ver qué tiene TSGDEV, `pnpm supabase db push --dry-run --remote` y **revisar que liste exactamente las migraciones esperadas**, y después `pnpm supabase db push --remote`. Al terminar, otro `--dry-run --remote` responde `Remote database is up to date`.
5. `pnpm db:types` y `pnpm security:check`.
