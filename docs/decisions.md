# Decisiones

Registro breve de decisiones de arquitectura (más reciente al final).

## 2026-11-22: decisiones iniciales

1. **Monorepo con pnpm workspaces.** `apps/web` por ahora; después se sumará la app de pilotos (Expo). Los scripts de la raíz delegan con `pnpm --filter web`.
2. **Node 24 LTS**, fijado en `.nvmrc`. El CI lo lee con `actions/setup-node` (`node-version-file: .nvmrc`). Netlify lo toma del `.nvmrc` del directorio base (la raíz), así que `netlify.toml` no define `NODE_VERSION`. Netlify soporta Node 24, por lo que no hizo falta bajar de versión.
3. **Sin Docker** en ningún entorno. Supabase se usará como proyecto remoto (sin `supabase start`).
4. **Interfaz en español (El Salvador) y código en inglés.** Equivalencias en `glossary.md`.
5. **Stack web:** Vite, React 19, TypeScript estricto, Tailwind CSS v4, React Router, TanStack Query, react-hook-form con zod, Vitest con Testing Library, ESLint y Prettier.
6. **TypeScript 6.0 en lugar de 7.0.** `typescript-eslint` aún no soporta TypeScript 7 (su rango de pares es `<6.1`). Se actualizará cuando lo soporte.
7. **Tokens de diseño en un solo archivo:** `apps/web/src/styles/theme.css` (`@theme` de Tailwind v4). Solo existen los puntos de quiebre `sm` (640 px) y `lg` (1024 px), que corresponden a tablet y escritorio.
8. **Fuentes autoalojadas** con `@fontsource-variable` (Inter y Space Grotesk), sin CDN.
9. **Capa de datos detrás de interfaces.** `VITE_DATA_MODE` (`mock` por defecto) elige entre `data/mock` (memoria y localStorage) y `data/supabase` (pendiente). Las pantallas usan solo hooks de TanStack Query, así que cambiar a Supabase no toca la interfaz.
10. **El mock imita las claves foráneas:** borrar una flota elimina en cascada sus vehículos, repuestos, adjuntos y mantenimientos, y crear registros hijos exige que el padre exista.
11. **Inicio de sesión de ejemplo:** en modo mock cualquier correo y contraseña inician sesión como `fleet_admin`. No hay credenciales en el código.
12. **`/diseno` solo en desarrollo.** La ruta y su `import()` están dentro de `import.meta.env.DEV`, así que no aparecen en el build de producción.
13. **Ventanas y menú móvil con `<dialog>` nativo,** que trae la captura de foco, el cierre con Esc y el fondo inerte sin dependencias.
14. **Seguridad:** sin secretos en el repositorio (`.env*` ignorados, salvo `.env.example`), solo la clave anon en el cliente y RLS activado en toda tabla.
15. **Commit inicial en `main`** (solo `.gitignore` y README) para tener una base contra la cual abrir PR. Es la única excepción a la regla de no trabajar en `main`. _(Reemplazada por la decisión 16.)_

## 2026-11-22: trabajo directo en `main`

16. **Sin ramas ni pull requests.** Se trabaja directo en `main` con commits pequeños (`feat`, `fix`, `chore`, `docs`). Como Netlify publica cada push a `main`, **solo se hace push con `lint`, `typecheck`, `test` y `build` en verde**, y solo al terminar cada bloque grande de una tarea. El CI sigue corriendo en cada push a `main` como red de seguridad. Ya no se crean `docs/pr-*.md` (el de la primera tarea queda como histórico); las capturas siguen en `docs/screenshots/`.
