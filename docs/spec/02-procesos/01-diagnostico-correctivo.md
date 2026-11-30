# Proceso 1: diagnóstico correctivo

## Objetivo

Registrar lo que está mal en un vehículo y los repuestos que hacen falta, y, con la aprobación del administrador, abrir la orden de trabajo y pedir los repuestos que no hay en existencia.

## Actores y capacidades

| Actor                                   | Qué hace                                          | Capacidad                        |
| --------------------------------------- | ------------------------------------------------- | -------------------------------- |
| Mecánico (cualquier rol de uso interno) | Registra y edita el diagnóstico                   | diagnoses.create, diagnoses.edit |
| Administrador o Jefatura                | Aprueba o rechaza                                 | diagnoses.approve                |
| Sistema                                 | Crea la orden de trabajo y la compra de faltantes | (dentro de la función)           |

## Estados del diagnóstico

`open` (abierto) a `approved` (aprobado) o `rejected` (rechazado); `approved` pasa a `closed` cuando se cierra su orden de trabajo (proceso 4). Un diagnóstico `rejected` o `closed` no se edita.

## Pasos

1. El mecánico elige el vehículo y escribe los hallazgos; se guarda en estado open con su fecha y, si lo indica, el kilometraje.
2. Agrega repuestos y cantidades (`diagnosis_items`). Solo repuestos activos del catálogo. Al agregar, la pantalla muestra la existencia actual y marca los que no alcanzan.
3. Pide aprobación. El administrador revisa y elige **Aprobar** (indicando el mecánico que ejecutará) o **Rechazar** (con un motivo en las notas).
4. Al aprobar, la función `approve_diagnosis` hace todo en una transacción:
   - Crea la orden de trabajo en estado open, con el vehículo, el mecánico y el diagnóstico de origen.
   - Copia los repuestos del diagnóstico a `work_order_items`, con unit_cost igual al precio de la última compra recibida (o 0 si nunca se compró).
   - Calcula los faltantes: cantidad pedida menos existencia actual, solo si es mayor que 0.
   - Si hay faltantes, crea una orden de compra en draft con un renglón por repuesto faltante (cantidad = faltante, precio = último precio de compra o precio de lista del proveedor más barato, o 0), con el diagnóstico de origen; el proveedor se elige según la nota de abajo.
   - Pasa el diagnóstico a approved y registra el cambio en la auditoría.
5. La función devuelve `{ work_order_id, purchase_order_id | null, shortages: [{part_id, missing}] }`. La pantalla muestra ambos documentos creados.

**Nota sobre el proveedor de la compra automática.** `purchase_orders.supplier_id` es obligatorio. Si todos los faltantes tienen un único proveedor que los vende, se usa ese. Si hay varios, se crea una compra por proveedor, eligiendo para cada repuesto el que tenga el precio de lista más bajo; si un repuesto no tiene proveedor, no entra en ninguna compra y la función lo devuelve en `shortages_without_supplier` para que la persona lo resuelva a mano.

## Función approve_diagnosis(p_diagnosis_id, p_mechanic_id)

| Validación                                           | Error                   |
| ---------------------------------------------------- | ----------------------- |
| El usuario tiene diagnoses.approve                   | not_authorized (42501)  |
| El diagnóstico existe y está open                    | diagnosis_not_open      |
| Tiene al menos un repuesto                           | diagnosis_without_items |
| p_mechanic_id es un empleado activo con rol mechanic | invalid_mechanic        |
| El vehículo no está out_of_service                   | vehicle_out_of_service  |

## Pantallas

`/diagnosticos` (lista y filtros por estado y vehículo), `/diagnosticos/nuevo`, `/diagnosticos/:id` (detalle, repuestos, aprobar y rechazar). Desde la ficha del vehículo, un botón "Registrar diagnóstico".

## Criterios de aceptación

- [ ] Se crea un diagnóstico con dos repuestos y se ve la existencia de cada uno.
- [ ] Aprobarlo con existencia suficiente crea solo la orden de trabajo.
- [ ] Aprobarlo con faltantes crea la orden de trabajo y una orden de compra en borrador con las cantidades faltantes.
- [ ] Si falla cualquier paso, no queda ningún documento a medias.
- [ ] Un diagnóstico rechazado no crea documentos y ya no se edita.
- [ ] Un Operario puede crear y editar diagnósticos, pero no aprobarlos.
- [ ] La aprobación queda en la auditoría.

## Supuestos

Un mecánico por orden de trabajo [Supuesto 3]. La compra de faltantes se crea en borrador y la revisa un comprador antes de enviarla.
