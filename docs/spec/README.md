# Especificación: administración de flota, repuestos, compras e inventario

Esta carpeta es la fuente de verdad para construir la segunda parte de la plataforma de Transporte Segovia. Va en el repositorio como `docs/spec/`. Claude Code debe leerla antes de cada fase y no inventar lo que aquí esté definido.

## Cómo está organizada

| Archivo                   | Contenido                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------- |
| `00-vision-y-alcance.md`  | Qué se construye, qué no, y la relación con lo ya construido                           |
| `01-modelo-de-datos.md`   | Las 29 tablas con columnas, tipos y reglas; vistas y funciones                         |
| `02-procesos/`            | Un archivo por proceso (8), con estados, pasos, validaciones y criterios de aceptación |
| `03-permisos.md`          | Capacidades nuevas y su asignación por rol                                             |
| `04-pantallas.md`         | Rutas, pantallas y componentes                                                         |
| `05-plan-de-migracion.md` | Cómo pasar del esquema actual al objetivo                                              |
| `06-fases-y-prompts.md`   | Orden de construcción y prompt de arranque de cada fase                                |

## Reglas que valen para todo

- Español en pantalla, inglés en código, tablas y columnas (`snake_case`). Glosario en `docs/glossary.md`.
- Nunca Docker. Todo comando de Supabase lleva `--remote`. Nada contra TSGDEV sin confirmación de la persona.
- Cada cambio de base de datos es una migración nueva; las ya aplicadas no se editan.
- Toda tabla con RLS activado y permisos explícitos; `anon` no recibe nada. Funciones con `search_path` fijo.
- Dinero en `numeric(12,2)`, cantidades en `numeric(12,2)`, fechas de calendario en `date` (zona America/El_Salvador), momentos en `timestamptz`.
- Los totales y la existencia no se guardan: se calculan con vistas.
- Los procesos de varios pasos son funciones transaccionales en la base (todo o nada).
- Cada fase termina con lint, typecheck, test, build, la prueba de seguridad y el contrato de repositorios en verde, y con `docs/features.md` actualizado.

## Decisiones asumidas

El borrador de diseño dejó diez preguntas. Esta especificación asume lo siguiente; cada punto está marcado con **[Supuesto n]** donde influye. Si Rafa o Nelson responden distinto, se cambia aquí primero y luego el código.

| n   | Pregunta                                        | Supuesto                                                                                                      |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | ¿Cuántos pilotos por vehículo?                  | Un solo piloto a la vez por vehículo; un piloto puede tener varios vehículos                                  |
| 2   | ¿Compatibilidad por modelo o por vehículo?      | Por modelo de vehículo, con rango de años opcional                                                            |
| 3   | ¿Mecánicos por orden de trabajo?                | Uno solo                                                                                                      |
| 4   | ¿Recepción completa o parcial? ¿Factura aparte? | Completa; la factura se registra en la propia orden de compra                                                 |
| 5   | ¿Compra para inventario o para un vehículo?     | Siempre entra al inventario; el vehículo es un dato opcional informativo                                      |
| 6   | ¿Bodegas y costo promedio?                      | Una sola bodega, sin costo promedio; el costo de salida por defecto es el precio de la última compra recibida |
| 7   | ¿Historial de vendedores?                       | Se conserva                                                                                                   |
| 8   | ¿Empleados con cuenta?                          | Opcional; los pilotos son empleados con rol piloto                                                            |
| 9   | ¿Pagos y créditos?                              | Fuera de alcance                                                                                              |
| 10  | ¿Tiempos y costos?                              | Se manejan aparte; esta especificación no los fija                                                            |

## Decisiones tomadas durante la construcción

Se anotan aquí y en `docs/decisions.md`.

| Fase     | Decisión                                                                                                                                                                                                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A        | La auditoría del proceso 6 (asignación y traslado) queda **Pendiente (Fase E)**: `audit_log` llega con la migración 10                                                                                                                                      |
| A        | Nueva función `end_vehicle_driver(vehicle_id)` para **Terminar asignación**: `vehicles.edit`, pone `assigned_to` en hoy; errores not_authorized (42501) y no_active_assignment                                                                              |
| A        | `assign_vehicle_driver` no acepta fechas futuras (antes: hasta 30 días): la asignación sin `assigned_to` es la vigente. La fecha debe ser posterior al inicio de la última asignación y, si esa terminó, posterior a su fin                                 |
| A        | `vehicle_drivers.vehicle_id` es cascade hasta la Fase E (migración 11 la pasa a restrict); `employees.supervisor_id` y `employees.profile_id` son on delete set null                                                                                        |
| A        | El estado "En taller" del vehículo es `in_shop`, como en la base, la capa de ejemplo y el código (la especificación decía otro nombre)                                                                                                                      |
| A        | Marca y modelo en la web son de solo lectura (salen de `vehicle_models` al leer); solo se guarda `modelId`                                                                                                                                                  |
| B        | `move_salesperson` también crea la primera asignación de un vendedor nuevo; dar de baja (is_active = false) cierra la asignación vigente con un trigger                                                                                                     |
| B        | Las tablas viejas quedan como `parts_legacy` y `part_attachments_legacy`; `20261128900000_drop_legacy_parts` las borra al final de la corrida                                                                                                               |
| Conexión | La Fase F desaparece: cada fase desde la B entrega su adaptador de Supabase, sus pantallas conectadas y sus casos en el contrato de repositorios. El módulo de flota y mantenimiento se conectó antes de la Fase B (`docs/deploy.md`)                       |
| A        | La migración 1 se aplicó en TSGDEV antes que la 2; la verificación está en `docs/phase-a-migration1-check.md`. Desde ahora, el dry-run y el push los hace la persona cuando el código está terminado, empezando por `pnpm supabase migration list --remote` |

## Cambios respecto al borrador de diseño

Al detallar los procesos aparecieron dos tablas que faltaban, por eso son 29 y no 27:

- `diagnosis_items`: los repuestos que el mecánico indica en un diagnóstico antes de que exista la orden de trabajo.
- `purchase_order_files`: las facturas y otros archivos de una orden de compra.
