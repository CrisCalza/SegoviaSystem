# 06. Fases y prompts

## Orden de construcción

Cada fase se entrega completa, con su migración, la capa de ejemplo, su adaptador de Supabase, las pantallas conectadas en los dos modos, las pruebas (incluidos sus casos en el contrato de repositorios) y la documentación, y se revisa antes de empezar la siguiente. El módulo de flota y mantenimiento ya está conectado a Supabase (`VITE_DATA_MODE=supabase`, `docs/deploy.md`); no hay una fase aparte de conexión.

| Fase | Contenido                                                         | Procesos | Migraciones |
| ---- | ----------------------------------------------------------------- | -------- | ----------- |
| A    | Empleados, modelos de vehículo, catálogos y asignación de pilotos | 6        | 1 y 2       |
| B    | Catálogo de repuestos, proveedores, sucursales, vendedores        | 8        | 3           |
| C    | Órdenes de compra e inventario                                    | 3 y 5    | 4 y 5       |
| D    | Diagnósticos y órdenes de trabajo                                 | 1 y 4    | 6, 7 y 8    |
| E    | Mantenimiento preventivo conectado, baja de vehículo y auditoría  | 2 y 7    | 9, 10 y 11  |

Por qué este orden: A y B son datos de apoyo sin dependencias; C da la primera entrega de valor (comprar y saber qué hay); D usa todo lo anterior; E cierra el ciclo preventivo y las reglas de retiro. Cada fase llega conectada a Supabase: no se deja la conexión para el final.

## Reglas de trabajo en todas las fases

- Se trabaja directo en `main`, con commits pequeños y push solo con lint, typecheck, test y build en verde.
- Cada fase empieza con un plan que la persona aprueba, y ninguna migración se aplica sin su confirmación. Todo comando de Supabase lleva `--remote`; nunca Docker.
- Cada fase termina con `docs/handoff.md` actualizado y las funciones nuevas en `docs/features.md` marcadas Hecho con su evidencia.
- Si algo de la especificación no cuadra con el código real, se detiene y se pregunta; no se inventa.

## Plantilla del prompt de cada fase

Se pega en Claude Code cambiando la letra de la fase y la lista de archivos.

```text
FLUJO: trabajas directo en main, sin ramas ni pull requests, con commits pequeños (feat, fix, chore o docs). Haz push a main solo al terminar cada bloque grande, con lint, typecheck, test y build en verde, y dime qué commits subiste. Si el push falla, avísame. Antes de empezar, haz git pull origin main.

Esta es la FASE <letra> de la especificación en docs/spec. Lee, en este orden: docs/spec/README.md, 00-vision-y-alcance.md, las tablas de esta fase en 01-modelo-de-datos.md, los procesos <lista> de 02-procesos/, 03-permisos.md, 04-pantallas.md, 05-plan-de-migracion.md y docs/handoff.md. Lo definido en la especificación no se reinventa; si no cuadra con el código real, detente y pregunta.

Reglas: nada contra TSGDEV sin mi confirmación; todo comando de Supabase lleva --remote (nunca Docker ni la base local); no hagas db push sin mi confirmación; las migraciones son nuevas y no editas las aplicadas; la web funciona en los dos modos (VITE_DATA_MODE=mock y supabase).

Tarea: <alcance de la fase, de la tabla de arriba>. Incluye: migraciones; políticas, vistas y funciones con la capacidad validada dentro; capacidades nuevas sincronizadas en role_capabilities, permissions.ts y supabase/tests/expected-capabilities.json; supabase/tests/allowed-functions.json actualizado; private.is_file_referenced si hay una tabla de archivos nueva; implementación de ejemplo con las mismas reglas y los mismos códigos de error; adaptador de Supabase en data/supabase con los errores nuevos en el traductor (una prueba por código); pantallas de 04-pantallas.md conectadas en los dos modos; datos de ejemplo de 05-plan-de-migracion.md (seed.sql y seed de ejemplo); pruebas de PGlite de la matriz de permisos por rol y por operación y de cada regla del proceso (las invariantes de invariants.test.ts deben seguir en verde); casos nuevos en el contrato de repositorios (data/contract), que corren en el CI contra la capa de ejemplo y con pnpm test:supabase contra TSGDEV; ampliación de supabase/tests/security-check.mjs con casos sobre objetos temporales; Vitest y Playwright (modo de ejemplo) de los criterios de aceptación de los procesos; pnpm security:summary; y la documentación (data-model.md, features.md, supabase-setup.md, decisions.md, handoff.md y progress.md).

ANTES DE ESCRIBIR CÓDIGO: entrégame un plan corto con las migraciones, las políticas, las funciones y los cambios de pantallas, y espera mi aprobación.

AL TERMINAR: lint, typecheck, test, build, pnpm security:check --self-check, pnpm test:supabase --self-check y Playwright en verde, y dime exactamente qué comandos ejecuto yo y en qué orden (pnpm supabase migration list --remote, dry-run con --remote, db push con --remote, pnpm db:types, pnpm security:check y pnpm test:supabase). Detente hasta que yo escriba "continúa con la Fase <siguiente>".
```

## Alcance de cada fase para el prompt

**Fase A.** Empleados con rol y jerarquía (sin ciclos), modelos de vehículo, categorías, unidades y tipos de mantenimiento (sin repuestos sugeridos todavía), `vehicles.model_id` en lugar de marca y modelo, asignación de pilotos con `assign_vehicle_driver`, pestaña Pilotos, pantallas Empleados y Catálogos. Procesos: 6.

**Fase B.** Reemplazar los repuestos por vehículo con el catálogo (código interno, categoría, unidad, mínimo, fotos y fichas, compatibilidad por modelo), proveedores con sucursales, vendedores con rotación y `move_salesperson`, repuestos por proveedor. Quitar la pestaña Repuestos de la ficha y borrar las tablas viejas al cerrar la fase. Procesos: 8.

**Fase C.** Órdenes de compra con sus estados, renglones, archivos de factura y `receive_purchase_order`; libro de inventario con `adjust_inventory`, vistas de existencia y alertas de reposición. Pantallas Compras e Inventario. Procesos: 3 y 5.

**Fase D.** Diagnósticos con sus repuestos y `approve_diagnosis`; órdenes de trabajo con renglones y `close_work_order` (salidas de inventario, odómetro, cierre del diagnóstico); pestañas Órdenes de trabajo e Historial de repuestos de la ficha. Procesos: 1 y 4.

**Fase E.** Repuestos sugeridos por tipo de mantenimiento y `create_work_order_for_maintenance`; cierre del mantenimiento desde la orden; regla de baja de vehículos (no eliminar con historial, marcar fuera de servicio); auditoría con sus triggers y lectura; resúmenes nuevos en el tablero de flotas. Procesos: 2 y 7.

## Adición a CLAUDE.md

Agregar al `CLAUDE.md` del repositorio, una sola vez:

```text
ESPECIFICACIÓN: la carpeta docs/spec es la fuente de verdad de administración de flota, repuestos, compras e inventario. Antes de tocar esos módulos, léela (README.md primero). Los totales y la existencia nunca se guardan: se calculan con vistas. Los procesos de varios pasos son funciones transaccionales de la base. inventory_movements solo se agrega: nunca update ni delete. Los estados protegidos (received, closed, approved) los fija la función correspondiente. Si la especificación y el código no coinciden, detente y pregunta.
```
