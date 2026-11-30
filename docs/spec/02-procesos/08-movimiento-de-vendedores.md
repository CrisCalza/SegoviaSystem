# Proceso 8: movimiento de vendedores entre sucursales

## Objetivo

Saber en qué sucursal de qué proveedor está cada vendedor hoy y conservar dónde estuvo antes, porque los vendedores rotan.

## Actores y capacidades

Administrador y Jefatura (suppliers.manage). Los demás roles de uso interno consultan.

## Datos

Proveedor, sucursal y vendedor son entidades distintas. El vendedor no pertenece a una sucursal fija: su ubicación sale de `salesperson_assignments`, y la sucursal actual es la asignación sin `assigned_to` (vista `salesperson_current_branch`).

## Pasos

1. El proveedor informa que un vendedor cambia de sucursal.
2. La persona abre el vendedor y elige **Trasladar**: sucursal nueva y fecha de inicio.
3. La función `move_salesperson(p_salesperson_id, p_branch_id, p_assigned_from)` cierra la asignación vigente con el día anterior a la nueva fecha y crea la nueva, en una transacción.
4. El vendedor aparece en la sucursal nueva, y el historial conserva las anteriores.

## Función move_salesperson

| Validación                                                 | Error                                |
| ---------------------------------------------------------- | ------------------------------------ |
| El usuario tiene suppliers.manage                          | not_authorized (42501)               |
| El vendedor y la sucursal están activos                    | invalid_salesperson o invalid_branch |
| La sucursal nueva no es la vigente                         | already_in_branch                    |
| La fecha no es anterior al inicio de la asignación vigente | invalid_date                         |

Un vendedor nuevo se crea con su primera asignación (alta de vendedor con sucursal y fecha de inicio). Dar de baja a un vendedor es marcarlo `is_active = false` y terminar su asignación vigente.

## Pantallas

`/proveedores/:id` con pestañas **Sucursales**, **Vendedores** (con su sucursal actual y el botón Trasladar) y **Repuestos que vende**. Ficha del vendedor con su historial de sucursales.

## Criterios de aceptación

- [ ] Trasladar un vendedor cierra su asignación anterior y crea la nueva.
- [ ] Nunca hay dos asignaciones vigentes del mismo vendedor, ni por la API.
- [ ] El historial muestra cada sucursal con sus fechas.
- [ ] Un vendedor inactivo no aparece en los listados por defecto, pero su historial se conserva.
- [ ] Un Operario puede ver proveedores y vendedores, pero no editarlos.

## Supuestos

Se conserva el historial de rotación [Supuesto 7].
