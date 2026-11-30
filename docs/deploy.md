# Despliegue en Netlify

Netlify publica cada push a `main` (build: `pnpm build`, carpeta `apps/web/dist`). La app es estática: lo que cambia entre el modo de ejemplo y Supabase son cuatro variables de entorno que Vite incrusta en el build.

## Variables

En Netlify: **Site configuration → Environment variables**. Después de cambiar una, lanza un deploy nuevo (**Deploys → Trigger deploy → Deploy site**): las variables se leen al construir, no al abrir la página.

| Variable                 | Valor                            | Para qué                                                                              |
| ------------------------ | -------------------------------- | ------------------------------------------------------------------------------------- |
| `VITE_DATA_MODE`         | `supabase` (o `mock`)            | De dónde salen los datos. Sin la variable: `mock` (datos de ejemplo en el navegador). |
| `VITE_AUTH_MODE`         | `supabase` (o `mock`)            | El inicio de sesión. Con `VITE_DATA_MODE=supabase` **debe** ser `supabase`.           |
| `VITE_SUPABASE_URL`      | `https://<proyecto>.supabase.co` | Project Settings → API → Project URL.                                                 |
| `VITE_SUPABASE_ANON_KEY` | la clave **anon public**         | Project Settings → API → anon public.                                                 |

Si falta una variable o no cuadra con el modo, la app no arranca a medias: muestra "Falta configurar la aplicación" con el nombre de cada variable que falta.

## La clave service role nunca va en la web

- En Netlify y en `apps/web/.env.local` va **solo** la clave anon. Todo lo que empieza con `VITE_` termina dentro del JavaScript público.
- La clave service role salta todas las reglas de seguridad (RLS). Si alguna vez se pega en una variable `VITE_`, rótala en Supabase (**Project Settings → API → Reset**) y vuelve a desplegar.
- La seguridad no depende de la web: cada tabla tiene RLS y cada función valida la capacidad dentro. La web solo oculta botones.

## Volver al modo de ejemplo

Cambia **una** variable: `VITE_DATA_MODE=mock` (o bórrala) y lanza un deploy. Los datos de ejemplo viven en el navegador de cada persona; la base no se toca. Con `VITE_AUTH_MODE=supabase` y `VITE_DATA_MODE=mock` el login es real pero los datos son de ejemplo.

## Quién puede entrar

- **Pueden entrar:** las cuentas de Supabase Auth con perfil activo y rol Administrador (`fleet_admin`), Jefatura (`manager`) u Operario (`operator`). Lo que cada una ve y hace sale de `my_capabilities()` (`docs/data-model.md`, matriz).
- **No pueden entrar:** cuentas inactivas y los roles reservados (`driver`, `observer`, `operations`): el login responde "Tu cuenta está desactivada" o "Tu cuenta no tiene acceso".
- Las cuentas nuevas se crean en Supabase (**Authentication → Users**) y llegan inactivas; el Administrador las activa y les da rol en **Usuarios**.
- En modo Supabase no existen las cuentas `@demo.segovia` ni la contraseña `demo1234`: esas son solo del modo de ejemplo.

## Antes de pasar Netlify a Supabase

1. La migración `20261127120000_storage_rollback_own_upload` aplicada (`docs/ejecucion-final.md`).
2. `pnpm security:check` y `pnpm test:supabase` en verde contra el proyecto.
3. La lista de `docs/acceptance-supabase.md` recorrida con las tres cuentas en `pnpm dev` con `VITE_DATA_MODE=supabase`.
4. En Supabase, **Authentication → URL Configuration**: agrega la URL de Netlify a "Site URL" y "Redirect URLs".
