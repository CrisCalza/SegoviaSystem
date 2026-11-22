# chore: project setup (repo, design system and mock data layer)

> Texto listo para pegar en el pull request `chore/project-setup` → `main`.

## Resumen

Primera etapa de la Plataforma Segovia: estructura del repositorio, sistema de diseño y una base que funciona sin base de datos.

- **Monorepo pnpm** (`apps/web`, `supabase/`, `docs/`) con Node 24 LTS fijado en `.nvmrc` y en `engines`.
- **apps/web**: Vite 8, React 19, TypeScript 6 en modo estricto (sin `any`), Tailwind CSS v4, React Router, TanStack Query, react-hook-form con zod, ESLint, Prettier, Vitest con Testing Library y fuentes autoalojadas (`@fontsource-variable`).
- **Sistema de diseño**: tokens en un único archivo (`src/styles/theme.css`) y 13 componentes base en `src/components/ui` (Button, Input, Select, Textarea, Badge, GlassPanel, Table, Tabs, Modal, ConfirmDialog, Toast, EmptyState, Spinner) con íconos SVG de trazo.
- **Diseño responsivo**: barra lateral de 248 px en escritorio; barra superior con menú lateral en móvil y tablet; tablas que se vuelven tarjetas en móvil; formularios de 1 o 2 columnas; Modal a pantalla completa en móvil.
- **Rutas**: `/` (Plataforma Segovia), `/login`, `/flotas` (selector de flota), `/flotas/:fleetId` (vehículos) y `/diseno` (**solo en desarrollo**: su chunk no está en el build de producción).
- **Capa de datos**: tipos de dominio en `src/domain`, interfaces en `src/data/types.ts`, implementación mock (memoria y localStorage, con cascada como las claves foráneas) y datos ficticios en `seed.ts` (2 flotas con 3 vehículos cada una). `src/data/supabase` queda con TODOs. `VITE_DATA_MODE` elige la implementación (por defecto `mock`) y las pantallas usan solo hooks de TanStack Query.
- **CI** (`.github/workflows/ci.yml`): pnpm, con Node tomado de `.nvmrc` (`node-version-file`); corre lint, typecheck, test y build. Sin Docker.
- **Netlify** (`netlify.toml`): ejecuta `pnpm build`, publica `apps/web/dist` y redirige todas las rutas a `index.html`. Toma Node de `.nvmrc` porque la base es la raíz, así que no se define `NODE_VERSION`. Netlify soporta Node 24.
- **Docs**: `CLAUDE.md`, `README.md`, `docs/glossary.md`, `docs/decisions.md` y la plantilla de PR.

### Notas

- `main` recibió un único commit inicial (`.gitignore` y README) para que exista una base. Es la excepción acordada.
- Se usa **TypeScript 6.0** y no 7.0 porque `typescript-eslint` aún no soporta la 7. Está anotado en `docs/decisions.md`.
- En modo mock, el inicio de sesión acepta cualquier correo y contraseña (rol `fleet_admin`). No hay credenciales en el código.

## Lista de verificación

- [x] **Pruebas**: `pnpm lint` (0 advertencias), `pnpm typecheck`, `pnpm test` (24 pruebas: CRUD y persistencia del mock, auth, vencimientos y componentes) y `pnpm build` pasan localmente.
- [x] **Capturas de pantalla** a 360, 768 y 1280 px (abajo y en `docs/screenshots/`).
- [x] **Migraciones de base de datos**: ninguna; todavía no existe el proyecto de Supabase.
- [x] **Variables de entorno nuevas**: `VITE_DATA_MODE`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en `.env.example`, sin valores.
- [x] Sin secretos en el código ni en el historial.
- [x] Sin Docker.

## Verificación responsiva (Playwright, 360, 768 y 1280 px)

Todas las comprobaciones automáticas pasaron:

- Sin desplazamiento horizontal en `/`, `/login`, `/flotas`, `/flotas/:id` y `/diseno` en los tres anchos.
- 360 y 768 px: el botón **Abrir menú** abre el panel lateral (enlaces, usuario y Cerrar sesión); **Cerrar menú** y **Esc** lo cierran, y el foco vuelve al botón.
- 1280 px: no hay botón de menú y la barra lateral mide 248 px.
- 360 px: tarjetas en lugar de tabla y Modal a pantalla completa (360×780). Desde 768 px se ve la tabla.
- Sin errores de consola.

## Capturas

|                    | 360 px                                                                                                                  | 768 px                                                                                                                  | 1280 px                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Inicio             | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-home.png?raw=true)         | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-home.png?raw=true)         | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/1280-home.png?raw=true)         |
| Login              | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-login.png?raw=true)        | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-login.png?raw=true)        | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/1280-login.png?raw=true)        |
| Selector de flota  | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-fleets.png?raw=true)       | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-fleets.png?raw=true)       | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/1280-fleets.png?raw=true)       |
| Vehículos          | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-fleet-detail.png?raw=true) | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-fleet-detail.png?raw=true) | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/1280-fleet-detail.png?raw=true) |
| Menú móvil abierto | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-menu-open.png?raw=true)    | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-menu-open.png?raw=true)    | (barra lateral fija)                                                                                                     |
| Modal              | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-modal.png?raw=true)        | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-modal.png?raw=true)        | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/1280-modal.png?raw=true)        |
| `/diseno`          | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/360-design.png?raw=true)       | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/768-design.png?raw=true)       | ![](https://github.com/CrisCalza/SegoviaSystem/blob/chore/project-setup/docs/screenshots/1280-design.png?raw=true)       |

## Cómo probar

```bash
nvm use            # Node 24
pnpm install
pnpm dev           # http://localhost:5173  ·  http://localhost:5173/diseno
```

🤖 Generated with [Claude Code](https://claude.com/claude-code)
