# Proceso 4: orden de trabajo

## Objetivo

Ejecutar una reparación o un mantenimiento sobre un vehículo, registrar los repuestos que se usaron, descontarlos del inventario y dejar el historial del vehículo.

## Actores y capacidades

| Actor                                   | Qué hace                          | Capacidad                                               |
| --------------------------------------- | --------------------------------- | ------------------------------------------------------- |
| Mecánico (cualquier rol de uso interno) | Edita renglones, inicia y cierra  | workorders.edit, workorders.close                       |
| Administrador o Jefatura                | Crea manualmente, anula y elimina | workorders.create, workorders.cancel, workorders.delete |

## Estados

`open` (abierta) a `in_progress` (en curso) a `closed` (cerrada). Desde `open` o `in_progress` se puede pasar a `cancelled`. Una orden `closed` o `cancelled` no se edita.

## Origen de una orden

Por un diagnóstico aprobado (proceso 1), por un mantenimiento (proceso 2) o creada a mano con **Nueva orden de trabajo** (sin origen). Nunca con diagnóstico y mantenimiento a la vez.

## Pasos

1. La orden nace open con vehículo, mecánico y descripción.
2. El mecánico la inicia (in_progress). Mientras no esté cerrada puede agregar, cambiar o quitar renglones (repuesto y cantidad). El costo unitario se propone del precio de la última compra recibida del repuesto y se puede cambiar.
3. Al agregar un renglón, la pantalla muestra la existencia actual. Si no alcanza, avisa y ofrece crear una compra, pero no bloquea: el bloqueo ocurre al cerrar.
4. Para cerrar indica el kilometraje del vehículo y notas. La función `close_work_order` valida y cierra.

## Función close_work_order(p_work_order_id, p_mileage_km, p_notes)

| Validación                                                                   | Error                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------ |
| El usuario tiene workorders.close                                            | not_authorized (42501)                                       |
| La orden está open o in_progress                                             | order_not_open                                               |
| p_mileage_km no es negativo y no es menor al kilometraje actual del vehículo | invalid_mileage                                              |
| La existencia alcanza para cada renglón                                      | insufficient_stock, con la lista de repuestos y lo que falta |

Efecto, en una transacción:

1. Por cada renglón inserta un movimiento `work` con `quantity_delta = -quantity`.
2. Guarda `closed_on` (hoy en El Salvador), `mileage_km` y las notas, y pasa a closed.
3. Sube el kilometraje del vehículo si el informado es mayor.
4. Si tiene diagnóstico de origen, lo pasa a closed.
5. Si tiene mantenimiento de origen, lo completa igual que `complete_maintenance` (fecha, kilometraje, costo = costo total de la orden) y programa el siguiente si hay repetición.
6. Registra el cierre en la auditoría.

Si la existencia no alcanza, la orden no se cierra y no se mueve nada; la persona debe recibir la compra pendiente o hacer un ajuste de inventario con su motivo y volver a cerrar.

## Pantallas

`/ordenes-de-trabajo` (lista con filtros por estado, vehículo y mecánico), `/ordenes-de-trabajo/nueva`, `/ordenes-de-trabajo/:id` (renglones, costo total calculado, acciones según el estado). En la ficha del vehículo, la pestaña **Órdenes de trabajo** y la pestaña **Historial de repuestos** (solo lectura, sale de la vista `vehicle_part_history`).

## Criterios de aceptación

- [ ] Cerrar una orden descuenta del inventario cada repuesto en su cantidad.
- [ ] Con existencia insuficiente no se cierra nada y el mensaje dice qué falta.
- [ ] El kilometraje del vehículo sube solo cuando el informado es mayor.
- [ ] Una orden cerrada ya no permite editar renglones.
- [ ] Cerrar una orden que viene de un mantenimiento lo marca hecho y programa el siguiente.
- [ ] Cerrar una orden que viene de un diagnóstico cierra el diagnóstico.
- [ ] El costo total sale de los renglones y no se guarda.
- [ ] El historial de repuestos del vehículo muestra los usados en órdenes cerradas.
