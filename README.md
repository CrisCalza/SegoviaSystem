# Plataforma Segovia

Plataforma web de entregas y flota para Transporte Segovia. El primer módulo es el mantenimiento de vehículos (flotas, vehículos, repuestos y mantenimientos).

## Requisitos

- Node.js: la versión de `.nvmrc` (24 LTS). Con nvm: `nvm use`.
- pnpm 10 o superior (`corepack enable` toma la versión de `packageManager`).
- **No se necesita Docker.**

## Primeros pasos

```bash
pnpm install
cp .env.example apps/web/.env.local   # opcional; por defecto usa datos de ejemplo (mock)
pnpm dev
```

- App: http://localhost:5173
- Guía de estilo (solo en desarrollo): http://localhost:5173/diseno

En modo `mock`, el inicio de sesión acepta cualquier correo y contraseña. Los datos se guardan en el `localStorage` del navegador y los archivos (fotos y PDF) en IndexedDB, así que sobreviven a las recargas. Para volver a los datos de ejemplo, usa **Restablecer datos de ejemplo** en la barra lateral, que no cierra la sesión.

## Scripts

| Comando          | Qué hace                               |
| ---------------- | -------------------------------------- |
| `pnpm dev`       | Servidor de desarrollo (Vite)          |
| `pnpm build`     | Build de producción en `apps/web/dist` |
| `pnpm lint`      | ESLint                                 |
| `pnpm typecheck` | Chequeo de tipos de TypeScript         |
| `pnpm test`      | Pruebas (Vitest)                       |
| `pnpm format`    | Formato con Prettier                   |

## Estructura

```
apps/web     aplicación web (Vite, React, TypeScript y Tailwind CSS)
supabase/    migraciones y configuración de Supabase (más adelante)
docs/        glosario, decisiones y capturas
```

## Variables de entorno

| Variable                 | Valores                           | Descripción                                 |
| ------------------------ | --------------------------------- | ------------------------------------------- |
| `VITE_DATA_MODE`         | `mock` (por defecto) o `supabase` | Fuente de datos                             |
| `VITE_SUPABASE_URL`      | URL del proyecto                  | Pendiente                                   |
| `VITE_SUPABASE_ANON_KEY` | Clave anon                        | Pendiente. Nunca uses la clave service role |

## Despliegue

Netlify, configurado en `netlify.toml`: ejecuta `pnpm build`, publica `apps/web/dist` y redirige todas las rutas a `index.html`.

Más detalles en [`CLAUDE.md`](CLAUDE.md), [`docs/glossary.md`](docs/glossary.md) y [`docs/decisions.md`](docs/decisions.md).
