# CLAUDE.md — Plataforma Segovia

## Contexto

Plataforma web de entregas y flota para **Transporte Segovia**, empresa de última milla de Walmart El Salvador.
Se construye por etapas:

1. **Mantenimiento de vehículos** (actual): flotas, vehículos, repuestos y mantenimientos, con tres roles de uso interno (Administrador, Jefatura y Operario).
2. Reportes de cobro.
3. App Android para pilotos (Expo).

## Stack

- `apps/web`: React 19, TypeScript (estricto), Vite, Tailwind CSS v4, React Router, TanStack Query, react-hook-form con zod.
- Pruebas: Vitest y Testing Library. Calidad: ESLint y Prettier.
- Backend (más adelante): Supabase (PostgreSQL, Auth y Storage). Hosting: Netlify. Gestor de paquetes: pnpm (workspaces). Node: versión en `.nvmrc`.

## Regla: nunca Docker

No se usa Docker: ni `Dockerfile`, ni `docker-compose`, ni `supabase start`, ni contenedores, tampoco en CI.
Si una herramienta lo exige, busca una alternativa y **avisa antes de seguir**.

La CLI de Supabase apunta a la base **local** (Docker) por defecto. Todo comando que deba tocar TSGDEV lleva `--remote`: `pnpm supabase db push --remote`, `pnpm supabase db push --dry-run --remote` y `pnpm supabase migration list --remote`. `pnpm db:types` ya lo incluye (`--remote=cwalmrmziihejidkksyh`). `link` es solo remoto y `migration new` solo local, así que no lo llevan. Nunca hagas `db push` sin la confirmación del usuario. Detalles en `docs/supabase-setup.md`.

## Idioma

- **Interfaz en español (El Salvador)**: textos, etiquetas, mensajes de error y rutas visibles (`/flotas`, `/diseno`).
- **Código en inglés**: identificadores, tipos, tablas, columnas, comentarios y mensajes de commit.
- Equivalencias en `docs/glossary.md`.

## Convenciones

- TypeScript estricto. **Prohibido `any`** (ESLint lo marca como error); usa `unknown` y valida.
- Componentes pequeños y enfocados; la lógica va en hooks y en `domain/`.
- Toda entrada de usuario se valida con **zod** (con `react-hook-form` y `zodResolver`).
- Imports con el alias `@/` (que apunta a `apps/web/src`).
- Accesibilidad: botones y enlaces reales (nada de `div` clicables), etiquetas reales en los campos, foco visible, objetivos táctiles de al menos 44 px, contraste de al menos 4.5:1 e íconos SVG de trazo (sin emojis).

## Capa de datos (regla)

- Tipos de dominio en `src/domain`; interfaces (`AuthService`, `UserRepository`, `FleetRepository`, `VehicleRepository`, `PartRepository`, `MaintenanceRepository`) en `src/data/types.ts`.
- Implementaciones: `src/data/mock` (memoria y localStorage, con datos de `src/data/seed.ts`) y `src/data/supabase` (login, usuarios, flotas, vehículos y sus archivos, mantenimientos, empleados, catálogos y pilotos; los repuestos por vehículo no se conectan). Los errores de la base pasan por `src/data/supabase/error-translator.ts`; cada código nuevo de una migración lleva su fila y su prueba.
- Contrato de repositorios (`src/data/contract`): los mismos casos corren en el CI contra la capa de ejemplo y con `pnpm test:supabase` contra TSGDEV. Cada repositorio o regla nueva agrega sus casos.
- `VITE_DATA_MODE` (`mock` | `supabase`, por defecto `mock`) elige los datos y `VITE_AUTH_MODE` (`mock` | `supabase`, por defecto `mock`) el login, en `src/data/services.ts`. Con datos de Supabase el login debe ser de Supabase; si falta una variable, la app muestra cuál (`configProblems`). Con datos de ejemplo, `withPermissions` aplica siempre la matriz del usuario conectado. Despliegue en `docs/deploy.md`.
- **Las pantallas solo hablan con las interfaces mediante los hooks de TanStack Query de `src/hooks`.** Nunca importes `data/mock` ni `data/supabase` desde páginas o componentes.
- Los datos de ejemplo son ficticios. Nunca uses datos reales.

## Roles y permisos (regla)

- Roles: `fleet_admin` (Administrador), `manager` (Jefatura) y `operator` (Operario). `driver`, `observer` y `operations` están reservados: acceso denegado en la web. Un usuario tiene un solo rol.
- Las capacidades (`data.read`, `fleets.manage`, `vehicles.*`, `files.upload`, `files.delete`, `parts.*`, `maintenances.*`, `users.manage`, `demo.delete`) viven en `public.role_capabilities` y en `src/domain/permissions.ts`; una prueba exige que coincidan. Si cambias una, cambia las dos en la misma migración.
- En la base, toda política, RPC y regla de Storage usa `has_capability('...')`; nunca `is_fleet_admin()` (solo informativa). Las invariantes de `src/data/supabase/invariants.test.ts` (RLS, nada para `anon`, `search_path` fijo, funciones en `supabase/tests/allowed-functions.json`, columnas de archivo en `private.is_file_referenced`) deben seguir en verde; `pnpm security:summary` regenera `docs/security-review.md`. Reemplazar un archivo es `files.upload`, quitarlo es `files.delete`. Los usuarios cambian solo con `assign_role` y `set_user_active`.
- En la web, oculta los botones sin permiso con `useCan('...')` y protege las pantallas con `<RequireCapability>`. Cada método nuevo de un repositorio necesita su capacidad en `src/data/permissions-guard.ts`.
- Cuentas de ejemplo: `admin`, `jefatura`, `operario`, `piloto` e `inactivo` `@demo.segovia`, contraseña `demo1234`. No hay acceso comodín.

## Diseño (tokens)

Tema claro tomado del logo (diseño v2): fondo de la app gris muy claro con tarjetas blancas, texto negro y acentos azul y rojo. Los tokens viven **solo** en `apps/web/src/styles/theme.css` (`@theme` de Tailwind v4). No escribas colores, radios ni sombras a mano en los componentes: agrega un token.

| Token                                            | Valor                             | Uso                                                               |
| ------------------------------------------------ | --------------------------------- | ----------------------------------------------------------------- |
| `bg`                                             | `#FFFFFF`                         | tarjetas, campos, barra lateral                                   |
| `canvas`                                         | `#F7F8FA`                         | fondo de la app (detrás de las tarjetas)                          |
| `surface`                                        | `#F5F6F8`                         | superficie suave: encabezado de tablas, zonas vacías, hover       |
| `border`                                         | `#E3E6EC`                         | bordes de tarjetas, separadores                                   |
| `control-border`                                 | `#7C8494`                         | borde de campos y botón secundario (3:1 sobre blanco)             |
| `fg` / `muted`                                   | `#111111` / `#4B5563`             | texto / texto secundario                                          |
| `primary` / `primary-hover` / `primary-tint`     | `#1E3A8A` / `#172E6E` / `#E8EDFB` | botón primario, enlaces, foco, menú activo, Disponible            |
| `primary-wash`                                   | `#F4F7FD`                         | resaltado de fila al pasar el cursor                              |
| `on-primary`                                     | `#FFFFFF`                         | texto sobre azul o rojo                                           |
| `danger` / `danger-hover` / `danger-tint`        | `#C8102E` / `#A60D26` / `#FDECEF` | peligro, errores, Próximo ≤ 15 días, Vencido, barra del menú      |
| `danger-strong`                                  | `#8F0B21`                         | texto de Vencido sobre el tinte rojo                              |
| `neutral-tint`                                   | `#EEF0F3`                         | etiquetas grises (Fuera de servicio, Hecho)                       |
| `shadow-card` / `shadow-raised` / `shadow-modal` | sombras muy suaves                | tarjetas / hover y flotantes / ventanas                           |
| `rounded-control` / `rounded-card`               | 12 px / 16 px                     | controles / tarjetas y ventanas                                   |
| `h-control` / `h-touch` / `w-sidebar`            | 48 / 44 / 248 px                  | alto de control, objetivo táctil, barra lateral                   |
| `w-logo` / `w-thumb-w` × `h-thumb-h` / `h-photo` | 148 / 64 × 44 / 320 px            | logo lateral / miniatura de la lista / foto principal de la ficha |
| `rounded-plate`, utilidades `plate` y `plate-lg` | 6 px; borde 1.5 / 2 px            | placa con aspecto de placa (`PlateTag`)                           |
| `text-page` / `text-section`                     | 32 px / 22 px                     | título de página / título de sección (texto 16 px, secundario 14) |

- Tipografía: Space Grotesk (peso 600) en títulos (`font-display`) e Inter en el texto (`font-sans`), interlineado 1.5. Se instalan como paquetes `@fontsource-variable`, sin CDN.
- Sin desenfoque, resplandores ni degradados. Tarjetas con la utilidad `card` (blanco, borde fino y sombra suave).
- Botones: primario azul con texto blanco; secundario con borde gris y texto negro; `danger` rojo sólido (confirmaciones), `danger-outline` y `danger-ghost` para borrados secundarios. Foco: contorno azul de 2 px separado 2 px.
- Menú activo: texto azul, fondo `primary-tint` y barra roja de 3 px a la izquierda. Elementos de 44 px; abajo, la tarjeta de usuario (avatar de iniciales, nombre, rol y Cerrar sesión).
- Tarjetas que son enlaces (flota): la utilidad `stretched-link` en el enlace del título cubre toda la tarjeta; los botones internos llevan `relative z-10`. Nunca botones dentro de un enlace.
- Componentes v2: `StatCard` (resumen), `FilterChip` (chips con contador y `aria-pressed`), `PlateTag`, `Avatar`. Pestañas con subrayado azul de 3 px.
- Etiquetas de estado (Badge), siempre con texto: Disponible = azul; En taller = borde y texto negros; Fuera de servicio = gris; Próximo ≤ 15 días = borde y texto rojos; Vencido = tinte rojo, texto rojo oscuro e ícono; Próximo a más de 15 días = azul; Hecho = gris con check; Cancelado = gris con borde.
- Logo (`src/assets/logo-segovia.png`, componente `Logo`): solo sobre blanco, sin deformar ni recolorear y con margen libre. 148 px de ancho en la barra lateral, 36 px de alto en la barra móvil, grande en el login. Los favicons se generan con `pnpm --filter web favicons` (sharp).
- Componentes base en `src/components/ui`. Para ver todas las variantes, abre `/diseno` (solo en desarrollo).

## Movimiento (v2)

- Tokens en `theme.css` (`@theme static`): `--dur-fast` 120 ms, `--dur-base` 180, `--dur-slow` 240, `--ease-out`, y específicos (`--dur-hover`, `--dur-close`, `--dur-tab`, `--dur-toast-*`, `--dur-count`, `--dur-progress`, `--stagger`). Úsalos con `duration-(--dur-*)` y las utilidades `animate-enter`, `animate-route`, `animate-skeleton`, `animate-toast-*`, `animate-zoom-in` y `animate-crossfade`.
- Solo se animan `transform` (incluye `translate` y `scale`) y opacidad. Los transforms de hover y de presión llevan `motion-safe:`. La única animación infinita es la de los esqueletos.
- `prefers-reduced-motion` deja todo en cambio inmediato. Lo que se anima con JavaScript consulta `prefersReducedMotion()` (`lib/reduced-motion.ts`).
- Ventanas: siempre `Modal` (o `useAnimatedDialog` para un `<dialog>` propio). El padre solo cambia `open`, y la salida de 140 ms y la vuelta del foco las hace el hook.
- Carga: esqueletos con `LoadingSkeleton`, `Skeleton` y `TableSkeleton`, que se ven después de 150 ms. El indicador giratorio va solo dentro de botones.
- Entrada: depende solo del pathname (`RouteContent`). Las listas escalonan con `useFirstAppearance` y `staggerStyle(i)` y llevan `data-stagger="list"`. Nunca animes por cambios en la URL de búsqueda.

## Responsividad

- Puntos de quiebre: móvil por debajo de 640 px, tablet con `sm` (640 a 1023 px) y escritorio con `lg` (desde 1024 px). Solo existen `sm` y `lg`.
- Debe usarse bien desde **360 px**, sin desplazamiento horizontal de la página.
- La barra lateral de 248 px solo aparece en escritorio. En móvil y tablet hay una barra superior con un botón de menú que abre un panel lateral (`MobileNav`).
- `Table`: tabla desde `sm`; en móvil, tarjetas apiladas que muestran la columna `primary` y el estado.
- Formularios: una columna en móvil y `sm:grid-cols-2` desde tablet. `Modal` ocupa toda la pantalla en móvil.
- Los filtros y las acciones usan `flex-wrap`: se reparten en varias líneas en lugar de salirse de la pantalla.

## Flujo de trabajo

- **Se trabaja directo en `main`**, sin ramas ni pull requests. Antes de empezar: `git checkout main && git pull`.
- Commits pequeños con prefijo `feat:`, `fix:`, `chore:` o `docs:`, en inglés.
- **Netlify publica cada push a `main`.** Nunca hagas push si `pnpm lint`, `pnpm typecheck`, `pnpm test` o `pnpm build` fallan.
- Push solo al terminar cada bloque grande de una tarea, con los cuatro chequeos en verde. Al terminar, reporta qué commits se subieron.
- No crees ramas ni archivos `docs/pr-*.md`. Las capturas de pantalla van en `docs/screenshots/`.

## Seguridad

- Sin secretos en el repositorio. Los valores locales van en `apps/web/.env.local`, que está ignorado por git. `.env.example` no lleva valores.
- En el frontend solo va la clave anon de Supabase. **Jamás uses la clave service role** en el código del cliente.
- **RLS activado en toda tabla**, con políticas por rol.

## Comandos (desde la raíz)

```bash
pnpm install     # dependencias
pnpm dev         # http://localhost:5173  (guía de estilo: /diseno)
pnpm lint        # ESLint, 0 advertencias
pnpm typecheck   # tsc
pnpm test        # Vitest
pnpm e2e         # Playwright en Chromium (fuera del CI; primero: pnpm --filter web exec playwright install chromium)
pnpm build       # build de producción en apps/web/dist
pnpm format      # Prettier
```

Antes de cada push a `main` deben pasar `lint`, `typecheck`, `test` y `build`, igual que en el CI.
ESPECIFICACIÓN: la carpeta docs/spec es la fuente de verdad de administración de flota, repuestos, compras e inventario. Antes de tocar esos módulos, léela (README.md primero). Los totales y la existencia nunca se guardan: se calculan con vistas. Los procesos de varios pasos son funciones transaccionales de la base. inventory_movements solo se agrega: nunca update ni delete. Los estados protegidos (received, closed, approved) los fija la función correspondiente. Si la especificación y el código no coinciden, detente y pregunta.
