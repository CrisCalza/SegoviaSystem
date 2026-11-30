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

| Pestaña (rótulo) | Nombre completo (título y aria-label) | `?pestana=` | Contenido |
| --- | --- | --- | --- |
| Datos | Datos | (ninguno) | Como hoy (fotos, tarjeta, placa, datos clave). La marca y el modelo salen de vehicle_models |
| Pilotos | Pilotos | pilotos | Piloto actual, historial, Asignar piloto y Terminar asignación |
| Mantenimientos | Mantenimientos | mantenimientos | Como hoy, con tipo y la acción Crear orden de trabajo |
| Compatibles | Repuestos compatibles | compatibles | Repuestos del modelo y año del vehículo, con existencia, mínimo, estado y precio (ver abajo) |
| Órdenes | Órdenes de trabajo | ordenes | Las del vehículo, con estado, mecánico y costo total, y el botón Nueva orden |
| Historial | Historial de repuestos | repuestos | Solo lectura, desde vehicle_part_history: repuesto, cantidad, costo, orden y fecha |

La pestaña Repuestos actual desaparece: su contenido pasa al catálogo y al historial.

Los rótulos son cortos; el nombre completo es el nombre accesible de la pestaña y el título (h2) de su panel cuando difiere. Si las seis no caben, la barra se desplaza en horizontal sin barra visible, con un degradado en el borde que tiene pestañas ocultas, flechas para el ratón y la pestaña activa siempre a la vista. El teclado usa flechas, Inicio y Fin.

### Compatibles (VEH-11)

- **Regla:** un repuesto es compatible si `part_compatibility` tiene una fila para el `model_id` del vehículo y (`year_from` es nulo o ≤ año) y (`year_to` es nulo o ≥ año). Un vehículo sin año solo recibe las filas sin límites (como en SQL). Función pura `coversYear` / `buildCompatibleParts` en `src/domain/compatibility.ts`, la misma en las dos capas de datos. Solo repuestos activos.
- **Tabla:** código interno (enlace a `/repuestos/:id`), nombre (con los años si la fila los limita), categoría, existencia, mínimo, estado (Disponible, Bajo el mínimo o Sin existencia) y el precio de lista más bajo entre sus proveedores. Tarjetas en móvil y esqueleto de carga.
- **Búsqueda y filtro en la URL:** `?buscar=` y `?mostrar=bajo|existencia` (Todos, Solo bajo el mínimo, Solo con existencia).
- **Nota fija:** "La compatibilidad se define por modelo: aplica a los N vehículos Marca Modelo", con el conteo real.
- **Vacío:** "Todavía no hay repuestos compatibles con Marca Modelo Año", con el botón de agregar para quien tenga permiso.
- **Agregar repuestos compatibles** (parts.edit; en la base, insertar es parts.create, que tienen los mismos roles): búsqueda en el catálogo activo sin los que ya están en el modelo, casillas, años opcionales (vacío = todos; atajo "Usar el año de este vehículo") y el resumen "Se agregarán N repuestos al modelo …". Inserta en lote y omite las filas existentes (`addCompatibilityBatch`).
- **Quitar de compatibles** (parts.delete: Admin y Jefatura), con confirmación que avisa que se quita para todo el modelo.
- **Datos:** `listCompatibleForVehicle` lee en grupo (vehículo, filas del modelo y, en paralelo, repuestos, `inventory_stock` y `supplier_parts`), nunca una consulta por repuesto. Sin migración.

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

El panel de `/flotas` es una sola cuadrícula de seis tarjetas iguales (3 columnas desde 1024 px, 2 de 640 a 1023 px y 1 en móvil), a 24 px de las tarjetas de flota: **Vehículos**, **Mantenimientos vencidos**, **Próximos en 15 días**, **En taller**, **Repuestos bajo el mínimo** y **Órdenes de trabajo abiertas**. Cada una lleva ícono, etiqueta y cifra; las dos últimas tienen destino y toda la tarjeta es el enlace, con una línea final "Ver … →": `/inventario?bajo=1` y `/ordenes-de-trabajo?estado=activas`. Sin posicionamiento absoluto.

Las cifras salen de las mismas funciones que los filtros de esas listas (`partsBelowMinimum` e `isActiveWorkOrder`), así que coinciden siempre. En Inventario, cada repuesto bajo el mínimo muestra existencia, mínimo y la cantidad sugerida (mínimo menos existencia), y "Crear orden de compra" la lleva a `/compras/nueva`.

## Criterios de aceptación generales

- [ ] Cada ruta de la tabla existe, está protegida y respeta las capacidades.
- [ ] Ninguna pantalla muestra totales ni existencias guardadas: todo viene de vistas.
- [ ] Búsqueda, filtros, orden y página sobreviven a recargar y al botón Atrás.
- [ ] Todas se ven bien a 360, 768 y 1280 px, con foco visible y contraste 4.5:1.
- [ ] El menú móvil incluye los mismos grupos.
