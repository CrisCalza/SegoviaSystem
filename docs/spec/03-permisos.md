# 03. Permisos

Se mantiene el mecanismo ya construido: `role_capabilities`, `has_capability(text)`, `my_capabilities()` y la tabla de capacidades en `domain/permissions.ts`, que una prueba compara con la base. Esta fase solo agrega capacidades. Los roles siguen siendo Admin (`fleet_admin`), Jefatura (`manager`) y Operario (`operator`); `driver`, `observer` y `operations` siguen reservados y sin acceso.

Nelson indicó que los permisos finos no son prioridad. La matriz de abajo es una propuesta razonable para no bloquear el flujo; cambiarla es cambiar datos en `role_capabilities` y en `permissions.ts`, no reescribir políticas.

## Capacidades nuevas

| Capacidad                            | Para qué                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| catalogs.manage                      | Modelos de vehículo, categorías, unidades y tipos de mantenimiento con sus repuestos sugeridos |
| suppliers.manage                     | Proveedores, sucursales, vendedores, rotación y repuestos por proveedor                        |
| purchases.create, purchases.edit     | Crear y editar órdenes de compra en borrador y enviarlas                                       |
| purchases.receive                    | Recibir una orden (entrada al inventario)                                                      |
| purchases.cancel, purchases.delete   | Anular y eliminar órdenes                                                                      |
| inventory.adjust                     | Ajustes de inventario                                                                          |
| diagnoses.create, diagnoses.edit     | Registrar y editar diagnósticos                                                                |
| diagnoses.approve                    | Aprobar o rechazar diagnósticos                                                                |
| diagnoses.delete                     | Eliminar diagnósticos abiertos o rechazados                                                    |
| workorders.create                    | Crear una orden de trabajo manual y convertir un mantenimiento en orden                        |
| workorders.edit, workorders.close    | Editar renglones, iniciar y cerrar                                                             |
| workorders.cancel, workorders.delete | Anular y eliminar                                                                              |
| employees.manage                     | Altas, bajas y cambios de empleados y de su rol de empleado                                    |
| audit.read                           | Leer el registro de auditoría                                                                  |

Las capacidades ya existentes (data.read, fleets.manage, vehicles._, files._, parts._, maintenances._, users.manage y demo.delete) conservan su significado. `parts.*` ahora se refiere al catálogo de repuestos.

## Matriz

| Capacidad                                            | Admin | Jefatura | Operario |
| ---------------------------------------------------- | ----- | -------- | -------- |
| data.read, incluidos precios y costos                | Sí    | Sí       | Sí       |
| catalogs.manage                                      | Sí    | Sí       | No       |
| suppliers.manage                                     | Sí    | Sí       | No       |
| parts.create, parts.edit                             | Sí    | Sí       | Sí       |
| parts.delete                                         | Sí    | Sí       | No       |
| files.upload                                         | Sí    | Sí       | Sí       |
| files.delete                                         | Sí    | Sí       | No       |
| purchases.create, purchases.edit, purchases.receive  | Sí    | Sí       | Sí       |
| purchases.cancel, purchases.delete                   | Sí    | Sí       | No       |
| inventory.adjust                                     | Sí    | Sí       | No       |
| diagnoses.create, diagnoses.edit                     | Sí    | Sí       | Sí       |
| diagnoses.approve, diagnoses.delete                  | Sí    | Sí       | No       |
| workorders.create                                    | Sí    | Sí       | No       |
| workorders.edit, workorders.close                    | Sí    | Sí       | Sí       |
| workorders.cancel, workorders.delete                 | Sí    | Sí       | No       |
| maintenances.create, maintenances.edit               | Sí    | Sí       | Sí       |
| maintenances.delete                                  | Sí    | Sí       | No       |
| vehicles.create, vehicles.edit, vehicles.delete      | Sí    | Sí       | No       |
| employees.manage                                     | Sí    | Sí       | No       |
| fleets.manage, users.manage, demo.delete, audit.read | Sí    | No       | No       |

El Operario ve los precios y costos, como confirmó el cliente. El vínculo entre un empleado y una cuenta de acceso (`employees.profile_id`) lo cambia solo quien tenga `users.manage`.

## Políticas por tabla

Una política por operación, siempre con `has_capability`. Donde diga "ninguna", la tabla no tiene política ni permiso para esa operación: solo las funciones (security definer, con la capacidad validada dentro) la modifican.

| Tabla                                                                                        | select     | insert                                                        | update                                                                                   | delete                                   |
| -------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------- |
| employee_roles                                                                               | data.read  | ninguna                                                       | ninguna                                                                                  | ninguna                                  |
| employees                                                                                    | data.read  | employees.manage                                              | employees.manage (profile_id: users.manage)                                              | employees.manage                         |
| vehicle_models, part_categories, units_of_measure, maintenance_types, maintenance_type_parts | data.read  | catalogs.manage                                               | catalogs.manage                                                                          | catalogs.manage                          |
| vehicle_drivers                                                                              | data.read  | ninguna (assign_vehicle_driver)                               | ninguna (assign_vehicle_driver y end_vehicle_driver)                                     | ninguna                                  |
| parts, part_files, part_compatibility                                                        | data.read  | parts.create (part_files: files.upload)                       | parts.edit (part_files: files.upload)                                                    | parts.delete (part_files: files.delete)  |
| suppliers, supplier_branches, salespeople, supplier_parts                                    | data.read  | suppliers.manage                                              | suppliers.manage                                                                         | suppliers.manage                         |
| salesperson_assignments                                                                      | data.read  | ninguna (move_salesperson)                                    | ninguna                                                                                  | ninguna                                  |
| purchase_orders                                                                              | data.read  | purchases.create                                              | purchases.edit, solo en draft o sent; el paso a received solo con receive_purchase_order | purchases.delete, solo draft o cancelled |
| purchase_order_items                                                                         | data.read  | purchases.edit, solo si la orden está en draft                | purchases.edit, solo en draft                                                            | purchases.edit, solo en draft            |
| purchase_order_files                                                                         | data.read  | files.upload                                                  | ninguna                                                                                  | files.delete                             |
| inventory_movements                                                                          | data.read  | ninguna (funciones)                                           | ninguna, para nadie                                                                      | ninguna, para nadie                      |
| diagnoses                                                                                    | data.read  | diagnoses.create                                              | diagnoses.edit, solo open; approved y rejected solo con approve_diagnosis                | diagnoses.delete                         |
| diagnosis_items                                                                              | data.read  | diagnoses.edit, solo si el diagnóstico está open              | idem                                                                                     | idem                                     |
| work_orders                                                                                  | data.read  | workorders.create (o las funciones de origen)                 | workorders.edit; closed solo con close_work_order                                        | workorders.delete, solo open o cancelled |
| work_order_items                                                                             | data.read  | workorders.edit, solo si la orden no está closed ni cancelled | idem                                                                                     | idem                                     |
| audit_log                                                                                    | audit.read | ninguna (triggers)                                            | ninguna                                                                                  | ninguna                                  |

Los pasos de estado protegidos (received, closed, approved) los fija la función correspondiente; un trigger de guarda rechaza el cambio directo con el error `use_function`, usando la misma técnica verificable que ya protege el odómetro (rol efectivo de la función, nunca una variable de sesión).

## Storage

Se mantiene el bucket privado `vehicle-files`. Rutas nuevas, todas validadas contra una fila existente:

- `parts/{part_id}/...` para fotos y fichas del repuesto.
- `purchases/{purchase_order_id}/...` para facturas.

Leer con data.read; subir y reemplazar con files.upload; borrar con files.delete o cuando la ruta ya esté en la cola `storage_deletions`, igual que hoy. Los triggers de cola cubren `part_files` y `purchase_order_files`.

## Pruebas obligatorias

- En PGlite: cada celda de la matriz, por rol y por operación, para todas las tablas, vistas y funciones nuevas, y que ningún rol pueda hacer update ni delete en `inventory_movements`.
- En `security-check.mjs`: un caso por celda sobre objetos temporales creados por el Admin, nunca sobre datos de ejemplo, y los intentos del Operario de saltarse las funciones (recibir una compra, cerrar una orden o fijar un estado protegido por la API directa) deben fallar.
- La prueba que compara `role_capabilities` con `permissions.ts` debe cubrir las capacidades nuevas.
