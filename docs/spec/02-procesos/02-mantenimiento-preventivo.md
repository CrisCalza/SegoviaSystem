# Proceso 2: mantenimiento preventivo

## Objetivo

Que los servicios periódicos (por ejemplo, cambio de aceite cuatro veces al año, aceite de caja una vez al año, filtros de aire cada mes) se avisen solos, se conviertan en orden de trabajo y, si falta algún repuesto, en orden de compra.

## Actores y capacidades

| Actor                    | Qué hace                                        | Capacidad                         |
| ------------------------ | ----------------------------------------------- | --------------------------------- |
| Sistema                  | Calcula el estado Próximo y Vencido (ya existe) | Ninguna                           |
| Jefatura o Administrador | Convierte el mantenimiento en orden de trabajo  | workorders.create                 |
| Mecánico                 | Ejecuta la orden                                | workorders.edit, workorders.close |

## Qué ya existe y se conserva

Mantenimientos programados con repetición, estados Próximo, Vencido, Hecho y Cancelado, alertas por flota y por vehículo, y la función `complete_maintenance`.

## Qué se agrega

1. Tipos de mantenimiento (`maintenance_types`) con su frecuencia en meses y su lista de repuestos sugeridos (`maintenance_type_parts`). Ejemplo: "Cambio de aceite", cada 3 meses, 8 litros de aceite y 1 filtro.
2. Al programar un mantenimiento se elige el tipo; el título por defecto es el nombre del tipo y la repetición por defecto es su frecuencia.
3. En un mantenimiento programado (Próximo o Vencido) aparece la acción **Crear orden de trabajo**.

## Función create_work_order_for_maintenance(p_maintenance_id, p_mechanic_id)

1. Valida que el mantenimiento esté `scheduled`, que no tenga ya una orden de trabajo abierta (error `maintenance_already_has_order`) y que el mecánico sea válido.
2. Crea la orden de trabajo (vehículo del mantenimiento, `maintenance_id`).
3. Si el mantenimiento tiene tipo, copia sus repuestos sugeridos a `work_order_items` (cantidad sugerida, costo por defecto igual al de la última compra).
4. Calcula faltantes contra la existencia y, si los hay, crea la orden de compra en borrador igual que en el proceso 1.
5. Devuelve los identificadores creados y los faltantes.

## Cierre

Cuando la orden de trabajo se cierra (proceso 4), la función de cierre completa el mantenimiento de origen con el mismo efecto que `complete_maintenance`: lo marca como hecho, guarda fecha, kilometraje y costo, programa el siguiente según la repetición y sube el odómetro si corresponde. Quien llama a `close_work_order` no tiene que completar el mantenimiento aparte.

## Pantallas

Pestaña Mantenimientos de la ficha (botón Crear orden de trabajo), `/catalogos/tipos-de-mantenimiento` (alta y edición de tipos con sus repuestos sugeridos), y el formulario de programar mantenimiento con el selector de tipo.

## Criterios de aceptación

- [ ] Se crea el tipo "Cambio de aceite" con frecuencia 3 y dos repuestos sugeridos.
- [ ] Programar un mantenimiento de ese tipo propone título y repetición.
- [ ] Crear la orden de trabajo copia los repuestos sugeridos.
- [ ] Con faltantes se crea una orden de compra en borrador; sin faltantes, no.
- [ ] Cerrar la orden completa el mantenimiento y programa el siguiente a 3 meses.
- [ ] No se puede crear una segunda orden abierta para el mismo mantenimiento.
- [ ] Los mantenimientos sin tipo siguen funcionando como hoy.
