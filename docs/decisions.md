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
10. **El mock imita las claves foráneas:** borrar una flota elimina en cascada sus vehículos, repuestos, adjuntos y mantenimientos, y crear registros hijos exige que el padre exista. _(La cascada de flotas fue reemplazada por la decisión 17.)_
11. **Inicio de sesión de ejemplo:** en modo mock cualquier correo y contraseña inician sesión como `fleet_admin`. No hay credenciales en el código.
12. **`/diseno` solo en desarrollo.** La ruta y su `import()` están dentro de `import.meta.env.DEV`, así que no aparecen en el build de producción.
13. **Ventanas y menú móvil con `<dialog>` nativo,** que trae la captura de foco, el cierre con Esc y el fondo inerte sin dependencias.
14. **Seguridad:** sin secretos en el repositorio (`.env*` ignorados, salvo `.env.example`), solo la clave anon en el cliente y RLS activado en toda tabla.
15. **Commit inicial en `main`** (solo `.gitignore` y README) para tener una base contra la cual abrir PR. Es la única excepción a la regla de no trabajar en `main`. _(Reemplazada por la decisión 16.)_

## 2026-11-22: trabajo directo en `main`

16. **Sin ramas ni pull requests.** Se trabaja directo en `main` con commits pequeños (`feat`, `fix`, `chore`, `docs`). Como Netlify publica cada push a `main`, **solo se hace push con `lint`, `typecheck`, `test` y `build` en verde**, y solo al terminar cada bloque grande de una tarea. El CI sigue corriendo en cada push a `main` como red de seguridad. Ya no se crean `docs/pr-*.md` (el de la primera tarea queda como histórico); las capturas siguen en `docs/screenshots/`. Se eliminó `.github/pull_request_template.md` porque ya no hay pull requests.

## 2026-11-22: flotas y vehículos

17. **No se borran flotas con vehículos** (equivale a `ON DELETE RESTRICT`). El repositorio lanza `FleetHasVehiclesError` y la interfaz explica por qué. Borrar un vehículo sí borra en cascada sus repuestos, mantenimientos y la foto de la tarjeta de circulación.
18. **Placa y código interno únicos**, guardados en mayúsculas y sin espacios repetidos. El formulario los consulta al guardar (`isPlateTaken` e `isInternalCodeTaken`) para mostrar el error en el campo, y el repositorio vuelve a validar y lanza `DuplicateValueError`, así la regla se cumple aunque se salte el formulario. En Supabase serán índices `UNIQUE` sobre `upper(...)`.
19. **Archivos en una interfaz propia (`FileStorage`)**. En modo mock se guardan en IndexedDB con `idb-keyval` como `ArrayBuffer` más el tipo MIME, y el progreso se simula leyendo el archivo por bloques. Más adelante se usará Supabase Storage. Al reemplazar o eliminar la tarjeta se borra el archivo anterior.
20. **Validación de archivos antes de subir:** JPG, PNG, WEBP o PDF, de hasta 10 MB y no vacíos.
21. **"Restablecer datos de ejemplo"** solo existe en modo mock (`DataServices.demo`). Vuelve los datos y los archivos al seed original y **no cierra la sesión**.
22. **La clave de localStorage pasa a `segovia.mock.v2`** porque cambió la forma de los datos. La clave `v1` se borra al iniciar.
23. **El estado de la lista de vehículos vive en la URL** (`?q=&estado=&orden=&pagina=`), así que Atrás, recargar y compartir el enlace conservan la búsqueda, el filtro, el orden y la página. La búsqueda, el filtro, el orden y la paginación son una función pura (`queryVehicles`) que corre en el cliente; con 25 vehículos no hace falta paginar en el servidor.
24. **Código por funcionalidad** (`src/features/fleets` y `src/features/vehicles`) y **todos los textos en `src/i18n/es.ts`**. La guía `/diseno` es la excepción: es una herramienta de desarrollo.
25. **El vencimiento de la tarjeta de circulación** (`circulationCardExpiresOn`) es un campo propio que se edita en la pestaña Datos y tiene **su propio aviso** en el panel de la tarjeta: vencida (rojo), vence en 15 días o menos (ámbar, con los días restantes) o solo la fecha. _(Revisada por la decisión 26.)_
26. **Las etiquetas Próximo y Vencido de la lista de vehículos dependerán de los mantenimientos** (Prompt 6), no de la tarjeta de circulación. Mientras no haya mantenimientos, la lista no muestra esas etiquetas; una prueba lo verifica. `DueBadge` sigue en el sistema de diseño para ese uso.

## 2026-11-23: repuestos

27. **Modelo de repuesto:** nombre y dónde se compró son obligatorios. El código, la fecha de compra, el costo unitario y las notas son opcionales. La cantidad es mayor que 0 y admite hasta 2 decimales (por ejemplo, 4.5 litros); el costo, si se indica, es 0 o más. Se quitaron `installedOn` y `nextReplacementOn`, porque la fecha del próximo cambio les toca a los mantenimientos. **TODO Supabase** (anotado también en `apps/web/src/data/supabase/supabase-part-repository.ts`): `quantity` debe ser `numeric` con 2 decimales (`numeric(10,2)`, `CHECK (quantity > 0)`), y `unit_cost` y `purchase_date` deben admitir valores vacíos (`NULL`).
28. **Adjuntos de repuestos:** cada uno guarda el archivo en el mismo almacenamiento que la tarjeta de circulación (IndexedDB en mock), con un tipo (factura, foto u otro) que se puede cambiar. `addAttachment` sube primero el archivo y solo después registra el adjunto: si la subida falla, no queda nada a medias y el repuesto no se toca, así que se puede reintentar.
29. **Borrado en cascada con archivos:** borrar un repuesto borra sus adjuntos y sus archivos. Borrar un vehículo borra sus repuestos, los adjuntos de esos repuestos **y sus archivos** (antes quedaban archivos huérfanos en IndexedDB), sus mantenimientos y la tarjeta. En Supabase, la cascada de claves foráneas borra las filas, pero los objetos de Storage hay que borrarlos aparte.
30. **Seed de repuestos con fechas relativas a hoy:** `createSeedData(now)` genera las compras dentro de los 12 meses anteriores a `now`, para que la demostración siempre se vea actual. La clave de localStorage pasa a `segovia.mock.v3`; las claves `v1` y `v2` se borran al iniciar.
31. **El total de repuestos suma todo lo que pasa la búsqueda y el filtro de fechas, en todas las páginas**, no solo las 10 filas visibles. Los totales se calculan en centavos enteros (cantidad × costo) para evitar errores de redondeo. Un repuesto sin costo cuenta en la cantidad, no suma al total, y el resumen lo indica ("1 repuesto sin costo no suma").
32. **Filtro por fechas inclusivo** (`desde` ≤ fecha ≤ `hasta`). Con cualquier extremo definido, los repuestos sin fecha de compra quedan fuera. Si "Desde" es posterior a "Hasta" se muestra un aviso y la lista queda vacía. Al ordenar, los valores vacíos van siempre al final, en ambas direcciones.
33. **La pestaña activa de la ficha va en la URL** (`?pestana=repuestos`), junto con el estado de la lista de repuestos (`q`, `desde`, `hasta`, `orden`, `pagina`). Recargar, usar Atrás o compartir el enlace abre la misma vista. "Datos" es la pestaña por defecto y no agrega parámetro.
34. **Guardado de un repuesto con adjuntos:** primero se guarda el repuesto y después se suben los archivos pendientes, uno por uno y cada uno con su barra de progreso. Si alguno falla, el repuesto ya quedó guardado: la ventana pasa a "Editar repuesto" (así reintentar no lo crea dos veces) y el archivo muestra el error, "Reintentar" y "Quitar". En un repuesto existente, cambiar el tipo o eliminar un adjunto se aplica en el momento; los archivos nuevos se suben al guardar.
35. **Tipo sugerido de adjunto:** un PDF se propone como factura y una imagen como foto; se puede cambiar antes de subir y después.
36. **Código de archivos compartido** en `src/features/files` (reglas de tipo y tamaño, `useStoredFile`, `useObjectUrl`, `useDownloadFile` y `FilePreviewModal`), usado por la tarjeta de circulación y por los adjuntos. Los PDF se previsualizan con `<object>`, con un mensaje alternativo y los botones de descargar y abrir en otra pestaña por si el navegador no los muestra.
37. **`Table` con opción `dense`** (relleno de celda más corto) para tablas con muchas columnas, como Repuestos, que así cabe sin desplazamiento a 1280 px. En tablet, la tabla se desplaza dentro de su panel y la página no se mueve. El panel de la tabla es `relative`: antes, el `<caption>` accesible (posición absoluta) se escapaba del contenedor desplazable y creaba desplazamiento horizontal en la página cuando la tabla era más ancha que el panel.
38. **Al elegir archivos se copia la lista antes de limpiar el input:** el `FileList` es "vivo" y en navegadores reales se vacía al poner `value = ''`. jsdom no reproduce ese comportamiento, así que lo cubre la prueba en Chromium real.
