# Proceso 6: asignación y traslado de vehículo

## Objetivo

Saber quién maneja cada vehículo y desde cuándo, conservar el historial y poder trasladar un vehículo de una flota a otra con registro.

## Actores y capacidades

| Actor | Qué hace | Capacidad |
| --- | --- | --- |
| Administrador o Jefatura | Asigna pilotos y traslada vehículos | vehicles.edit |
| Cualquier rol de uso interno | Consulta | data.read |

## Asignación de piloto

Función `assign_vehicle_driver(p_vehicle_id, p_employee_id, p_assigned_from)`:

| Validación | Error |
| --- | --- |
| El usuario tiene vehicles.edit | not_authorized (42501) |
| El empleado está activo y tiene rol driver | invalid_driver |
| El vehículo no está out_of_service | vehicle_out_of_service |
| p_assigned_from no es posterior a hoy más 30 días ni anterior a la última asignación | invalid_date |
| El empleado ya es el piloto vigente de ese vehículo | already_assigned |

Efecto, en una transacción: si el vehículo tiene una asignación sin `assigned_to`, la cierra con el día anterior a `p_assigned_from`; inserta la nueva asignación sin `assigned_to`; registra el cambio en la auditoría. Un vehículo nunca tiene dos asignaciones que se traslapen [Supuesto 1]; la base lo garantiza con una restricción de exclusión.

Un piloto puede tener varios vehículos vigentes. Desasignar sin reemplazo: acción **Terminar asignación**, que pone `assigned_to` en hoy.

## Traslado de vehículo entre flotas

Es una edición normal de `vehicles.fleet_id` con la capacidad vehicles.edit. El trigger de auditoría guarda la flota anterior y la nueva. La ficha lo hace desde **Editar datos**, y la lista permite trasladar varios vehículos a la vez con la acción **Trasladar a otra flota**.

## Pantallas

Pestaña **Pilotos** en la ficha del vehículo: piloto actual, historial con fechas y los botones **Asignar piloto** y **Terminar asignación**. En el empleado con rol piloto, la lista de sus vehículos vigentes.

## Criterios de aceptación

- [ ] Asignar un piloto a un vehículo que ya tiene otro cierra la asignación anterior.
- [ ] No se pueden crear dos asignaciones traslapadas ni por la API.
- [ ] Un empleado que no es piloto no se puede asignar.
- [ ] Un piloto puede tener dos vehículos vigentes.
- [ ] El historial muestra todas las asignaciones con sus fechas.
- [ ] Trasladar un vehículo de flota deja registro en la auditoría con la flota anterior.

## Supuestos

Un piloto a la vez por vehículo; varios vehículos por piloto [Supuesto 1].
