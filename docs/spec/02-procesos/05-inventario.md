# Proceso 5: inventario

## Objetivo

Saber en todo momento cuánto hay de cada repuesto, de dónde salió cada número y cuándo hay que reponer.

## Principio

La existencia no se guarda. Es la suma de `inventory_movements.quantity_delta` por repuesto, y se consulta con la vista `inventory_stock`. El inventario se liga al código interno del repuesto, nunca al código del proveedor.

## Tipos de movimiento

| Tipo       | Signo        | Lo crea                            | Referencia                  |
| ---------- | ------------ | ---------------------------------- | --------------------------- |
| purchase   | Entra (+)    | receive_purchase_order (proceso 3) | Renglón de compra           |
| work       | Sale (-)     | close_work_order (proceso 4)       | Renglón de orden de trabajo |
| adjustment | Entra o sale | adjust_inventory                   | Ninguna; exige motivo       |

Los movimientos nunca se editan ni se borran. Un error se corrige con un ajuste contrario y su motivo.

## Función adjust_inventory(p_part_id, p_quantity_delta, p_reason)

| Validación                              | Error                  |
| --------------------------------------- | ---------------------- |
| El usuario tiene inventory.adjust       | not_authorized (42501) |
| El repuesto existe y está activo        | invalid_part           |
| p_quantity_delta no es 0                | invalid_quantity       |
| p_reason tiene al menos 5 caracteres    | reason_required        |
| La existencia resultante no es negativa | negative_stock         |

Efecto: inserta un movimiento `adjustment` con el usuario y la fecha de hoy, y un registro en la auditoría.

## Alertas de reposición

Un repuesto está por debajo del mínimo cuando `stock < min_stock` (vista `inventory_stock.below_min`). La pantalla de inventario lo resalta con una etiqueta roja "Bajo el mínimo" y ofrece **Crear orden de compra** con el repuesto y la cantidad sugerida: `min_stock - stock`. El panel del inicio muestra cuántos repuestos están bajo el mínimo.

## Pantallas

`/inventario`: tabla con código interno, nombre, categoría, unidad, existencia, mínimo y etiqueta de estado; búsqueda, filtro "Solo bajo el mínimo" y orden. `/inventario/:partId`: libro de movimientos del repuesto (fecha, tipo, cantidad, documento de origen con enlace, motivo, quién), y el botón **Ajustar** para quien tenga permiso.

## Criterios de aceptación

- [ ] La existencia mostrada siempre coincide con la suma de los movimientos.
- [ ] Recibir una compra y cerrar una orden de trabajo aparecen como movimientos con enlace a su documento.
- [ ] Un ajuste sin motivo o que deja la existencia negativa se rechaza.
- [ ] Un repuesto bajo el mínimo aparece resaltado y se puede iniciar su compra desde ahí.
- [ ] Nadie puede editar ni borrar un movimiento, ni por la API ni por la pantalla.
- [ ] La prueba de seguridad comprueba que update y delete sobre `inventory_movements` fallan para todos los roles.

## Supuestos

Una sola bodega y sin costo promedio [Supuesto 6].
