# Proceso 3: compra de repuestos

## Objetivo

Pedir repuestos a un proveedor, recibirlos con su factura y que la existencia del inventario suba de forma automática y trazable.

## Actores y capacidades

| Actor                                    | Qué hace                                         | Capacidad                                           |
| ---------------------------------------- | ------------------------------------------------ | --------------------------------------------------- |
| Comprador (cualquier rol de uso interno) | Crea, edita y envía órdenes; recibe la mercancía | purchases.create, purchases.edit, purchases.receive |
| Administrador o Jefatura                 | Anula y elimina órdenes                          | purchases.cancel, purchases.delete                  |

## Estados de la orden de compra

`draft` (borrador) a `sent` (enviada) a `received` (recibida). Desde `draft` o `sent` se puede pasar a `cancelled`. Una orden `received` o `cancelled` no se edita.

| Transición               | Quién             | Condiciones                                       |
| ------------------------ | ----------------- | ------------------------------------------------- |
| draft a sent             | purchases.edit    | Tiene al menos un renglón; ordered_on obligatoria |
| sent a received          | purchases.receive | Función receive_purchase_order                    |
| draft o sent a cancelled | purchases.cancel  | Nota con el motivo                                |

## Pasos

1. El comprador crea la orden: proveedor, comprador (por defecto él mismo), vehículo opcional, notas.
2. Agrega renglones: repuesto, cantidad y precio. Al elegir un repuesto, el precio se propone del precio de lista del proveedor (`supplier_parts.list_price`) y, si no hay, del precio de la última compra. Un repuesto que el proveedor no vende se puede agregar con una advertencia, y la pantalla ofrece registrarlo en `supplier_parts`.
3. Marca la orden como enviada (ordered_on).
4. Cuando llega la mercancía, registra la recepción: número de factura, fecha de la factura y el archivo de la factura (`purchase_order_files`).
5. La función `receive_purchase_order` registra una entrada de inventario por renglón, pasa la orden a received con su fecha y deja constancia en la auditoría.

## Función receive_purchase_order(p_order_id, p_invoice_number, p_invoice_date)

| Validación                                                                  | Error                   |
| --------------------------------------------------------------------------- | ----------------------- |
| El usuario tiene purchases.receive                                          | not_authorized (42501)  |
| La orden existe y está en sent                                              | order_not_sent          |
| Tiene al menos un renglón                                                   | order_without_items     |
| p_invoice_number no está vacío                                              | invoice_number_required |
| No existe otra orden recibida del mismo proveedor con ese número de factura | duplicate_invoice       |

Efecto, en una transacción: por cada renglón inserta un movimiento `purchase` con `quantity_delta = quantity`; actualiza `received_on` con la fecha de hoy en El Salvador, `invoice_number` e `invoice_date`; cambia el estado a received. Devuelve el total de movimientos creados.

## Pantallas

`/compras` (lista con filtros por estado, proveedor y fechas), `/compras/nueva`, `/compras/:id` (renglones, archivos, total calculado, acciones según el estado). Desde el proveedor y desde el repuesto, enlaces a sus compras.

## Criterios de aceptación

- [ ] Una orden en borrador se edita; enviada solo permite recibir o anular.
- [ ] El total sale de los renglones y no se guarda.
- [ ] Recibir una orden sube la existencia de cada repuesto exactamente en su cantidad.
- [ ] Recibir dos veces la misma orden es imposible.
- [ ] Una factura repetida del mismo proveedor se rechaza.
- [ ] Anular una orden enviada no mueve el inventario.
- [ ] Si falla la recepción a la mitad, no queda ninguna entrada registrada.
- [ ] La factura se sube y se ve desde la orden.

## Supuestos

La orden se recibe completa, sin entregas parciales [Supuesto 4]. El vehículo de la compra es solo informativo [Supuesto 5]. No hay pagos ni créditos [Supuesto 9].
