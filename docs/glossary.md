# Glosario español–inglés

La interfaz está en español (El Salvador). El código, las tablas y las columnas van en inglés.

| Español (interfaz)     | Inglés (código)  | Notas                                                                         |
| ---------------------- | ---------------- | ----------------------------------------------------------------------------- |
| flota                  | fleet            | tabla `fleets`, tipo `Fleet`                                                  |
| vehículo               | vehicle          | tabla `vehicles`, tipo `Vehicle`                                              |
| repuesto               | part             | tabla `parts`, tipo `Part`; adjuntos en `part_attachments` (`PartAttachment`) |
| mantenimiento          | maintenance      | tabla `maintenances`, tipo `Maintenance`                                      |
| administrador de flota | fleet_admin      | rol                                                                           |
| operación              | operations       | rol                                                                           |
| piloto                 | driver           | rol                                                                           |
| observador             | observer         | rol                                                                           |
| tarjeta de circulación | circulation card | columna `circulation_card_expires_on`                                         |
| factura                | invoice          | `PartAttachment.kind = 'invoice'`                                             |

## Estados

| Español                                          | Inglés                                                  | Color                   |
| ------------------------------------------------ | ------------------------------------------------------- | ----------------------- |
| Disponible                                       | `available`                                             | verde                   |
| En taller                                        | `in_shop`                                               | ámbar                   |
| Fuera de servicio                                | `out_of_service`                                        | gris                    |
| Próximo (vence en 15 días o menos)               | `upcoming`                                              | ámbar                   |
| Vencido                                          | `overdue`                                               | rojo                    |
| Programado / En proceso / Completado / Cancelado | `scheduled` / `in_progress` / `completed` / `cancelled` | estado de mantenimiento |
