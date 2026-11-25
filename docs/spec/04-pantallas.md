# 04. Pantallas

Todas las pantallas siguen el diseño v2 (blanco, negro, rojo y azul, logo, animaciones con movimiento reducido), son responsivas desde 360 px, usan los componentes de `components/ui`, textos en `i18n/es.ts`, estados de cargando (esqueletos), vacío y error, y mantienen búsqueda, filtros, orden y página en la URL. Los botones sin permiso se ocultan; entrar por la dirección a una pantalla sin permiso muestra "No tienes permiso para ver esta pantalla". Las tablas se ven como tarjetas en móvil.

## Menú lateral

| Grupo | Elementos |
| --- | --- |
| Flota | Flotas |
| Taller | Diagnósticos, Órdenes de trabajo |
| Almacén | Inventario, Repuestos, Compras, Proveedores |
| Administración | Empleados, Catálogos, Usuarios (solo con users.manage) |
| Próximamente | Pedidos, Reportes |

## Rutas

| Ruta | Pantalla | Proceso |
| --- | --- | --- |
| /flotas, /flotas/:fleetId/vehiculos, /vehiculos/:vehicleId | Ya existen; la ficha gana pestañas | 6, 7 |
| /diagnosticos, /diagnosticos/nuevo, /diagnosticos/:id | Diagnósticos | 1 |
| /ordenes-de-trabajo, /ordenes-de-trabajo/nueva, /ordenes-de-trabajo/:id | Órdenes de trabajo | 4 |
| /inventario, /inventario/:partId | Existencias y libro de movimientos | 5 |
| /repuestos, /repuestos/nuevo, /repuestos/:id | Catálogo de repuestos | 3 |
| /compras, /compras/nueva, /compras/:id | Órdenes de compra | 3 |
| /proveedores, /proveedores/nuevo, /proveedores/:id | Proveedores con sucursales y vendedores | 8 |
| /empleados, /empleados/nuevo, /empleados/:id | Empleados | 6 |
| /catalogos | Pestañas: Modelos de vehículo, Categorías, Unidades, Tipos de mantenimiento | 2 |
| /usuarios | Ya existe | |

## Ficha del vehículo: pestañas

| Pestaña | Contenido |
| --- | --- |
| Datos | Como hoy (fotos, tarjeta, placa, datos clave). La marca y el modelo salen de vehicle_models |
| Pilotos | Piloto actual, historial, Asignar piloto y Terminar asignación |
| Mantenimientos | Como hoy, con tipo y la acción Crear orden de trabajo |
| Órdenes de trabajo | Las del vehículo, con estado, mecánico y costo total, y el botón Nueva orden |
| Historial de repuestos | Solo lectura, desde vehicle_part_history: repuesto, cantidad, costo, orden y fecha |

La pestaña Repuestos actual desaparece: su contenido pasa al catálogo y al historial.

## Pantallas nuevas, en detalle

**Repuestos (catálogo).** Tabla: código interno, nombre, categoría, unidad, existencia, mínimo y etiqueta de estado. Filtros: texto, categoría y "Solo bajo el mínimo". Ficha: datos, fotos y fichas (`part_files`), modelos compatibles (agregar y quitar con rango de años), proveedores que lo venden con su código y precio de lista, y su libro de movimientos. Acciones: crear y editar (parts.create y parts.edit), eliminar (parts.delete), que se bloquea si el repuesto tiene movimientos, compras o renglones, y en ese caso se ofrece desactivarlo.

**Inventario.** Descrito en `02-procesos/05-inventario.md`.

**Compras.** Lista: número OC-000123, proveedor, comprador, estado, fecha y total calculado. Filtros: estado, proveedor y fechas. Detalle: encabezado, renglones editables en borrador, archivos de la factura, total y las acciones según el estado (Enviar, Recibir, Anular, Eliminar). El formulario de recepción pide número de factura, fecha y archivo.

**Proveedores.** Lista con nombre, NIT, teléfono, sucursales y estado. Ficha con pestañas Datos, Sucursales (alta, edición), Vendedores (con sucursal actual, Trasladar e historial) y Repuestos que vende (código del proveedor, precio de lista y plazo).

**Diagnósticos.** Lista con vehículo, fecha, quien lo reportó y estado. Formulario y detalle: hallazgos, kilometraje, repuestos con existencia al lado, y las acciones Pedir aprobación, Aprobar (con el mecánico) y Rechazar. Al aprobar, muestra enlaces a la orden de trabajo y a la compra creadas.

**Órdenes de trabajo.** Lista con número OT-000123, vehículo, mecánico, estado, fechas y costo total. Detalle: origen (diagnóstico o mantenimiento con enlace), renglones con existencia visible, y las acciones Iniciar, Cerrar (con kilometraje y notas), Anular. El error de existencia insuficiente se muestra como lista de repuestos con lo que falta.

**Empleados.** Lista con nombre, rol, jefe inmediato, estado y si tiene cuenta. Ficha: datos, rol, jefe (selector que no permite ciclos) y vínculo con una cuenta (solo con users.manage). Un empleado con documentos activos no se elimina: se desactiva.

**Catálogos.** Cuatro pestañas con alta, edición y desactivación en línea. Tipos de mantenimiento: nombre, frecuencia y la lista de repuestos sugeridos con cantidades. Modelos: marca y modelo, con el número de vehículos y repuestos que los usan.

## Tablero

El panel de `/flotas` agrega dos resúmenes: **Repuestos bajo el mínimo** y **Órdenes de trabajo abiertas**, con enlace a su lista filtrada.

## Criterios de aceptación generales

- [ ] Cada ruta de la tabla existe, está protegida y respeta las capacidades.
- [ ] Ninguna pantalla muestra totales ni existencias guardadas: todo viene de vistas.
- [ ] Búsqueda, filtros, orden y página sobreviven a recargar y al botón Atrás.
- [ ] Todas se ven bien a 360, 768 y 1280 px, con foco visible y contraste 4.5:1.
- [ ] El menú móvil incluye los mismos grupos.
