# Proceso 7: alta y baja de vehículo

## Objetivo

Crear vehículos con datos válidos y únicos, y retirarlos sin perder el historial de lo que se les hizo.

## Actores y capacidades

Administrador y Jefatura (vehicles.create, vehicles.edit, vehicles.delete). El Operario no crea ni elimina vehículos.

## Alta

1. La persona abre **Nuevo vehículo** en la flota: modelo (se elige de `vehicle_models` o se crea al momento con marca y modelo), código interno, placa, bastidor, año, color, tipo, combustible, kilometraje, estado y notas.
2. El sistema normaliza (mayúsculas, espacios repetidos) y valida: placa y código únicos, bastidor de 17 caracteres sin I, O ni Q, año entre 1980 y el año actual más 1.
3. Si es válido, guarda el vehículo y registra el alta en la auditoría. Después se pueden subir la tarjeta de circulación, la foto de la placa y las fotos del camión.
4. Si la placa o el código ya existen, el error aparece en el campo ("Ya existe un vehículo con esa placa").

## Baja

Un vehículo se retira de una de dos formas, según tenga o no historial:

| Situación                                       | Qué ocurre                                                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sin órdenes de trabajo, compras ni diagnósticos | Se puede eliminar (vehicles.delete). Se borran sus fotos, mantenimientos y asignaciones, y sus archivos se encolan para borrarse. Queda el registro de baja en la auditoría                |
| Con historial                                   | No se puede eliminar. La pantalla propone **Marcar como fuera de servicio** (status out_of_service): deja de aparecer al asignar pilotos y al crear órdenes, pero su historial se conserva |

Esto es un cambio respecto de hoy, en que se puede eliminar cualquier vehículo. La clave foránea de órdenes de trabajo, diagnósticos y compras hacia vehicles es `restrict`, de modo que la base también lo impide, y la pantalla explica el motivo.

## Auditoría

Altas, bajas y cambios de estado, de flota y de datos clave de `vehicles` quedan en `audit_log` con quién y cuándo.

## Criterios de aceptación

- [ ] Se crea un vehículo con un modelo existente y con uno nuevo creado al momento.
- [ ] Una placa o código repetidos se rechazan con el error en el campo, también por la API.
- [ ] Un vehículo sin historial se elimina y sus archivos desaparecen del almacenamiento.
- [ ] Un vehículo con una orden de trabajo no se puede eliminar; la pantalla ofrece fuera de servicio.
- [ ] Un vehículo fuera de servicio no se puede asignar a un piloto ni usar en una orden nueva.
- [ ] El alta y la baja aparecen en la auditoría.
- [ ] El Operario no ve los botones de crear ni eliminar vehículos.
