# 00. Visión y alcance

## Qué se construye

La administración de flota de Transporte Segovia deja de ser solo una ficha por vehículo y pasa a cubrir el ciclo completo de un repuesto: se define en un catálogo, se compra a un proveedor, entra al inventario, se usa en una orden de trabajo sobre un vehículo, y todo queda trazado.

Problema de negocio que lo origina: cuando la persona que sabe qué comprar, dónde y a qué precio no está, la operación se detiene y los camiones quedan esperando mantenimiento. El sistema debe guardar ese conocimiento: qué repuesto usa cada modelo, quién lo vende y a qué precio, qué hay en existencia y qué se le hizo a cada camión.

## Flujo central

Diagnóstico o mantenimiento programado, luego orden de trabajo y, si faltan repuestos, orden de compra; la compra recibida es una entrada al inventario y la orden de trabajo cerrada es una salida.

## Dentro del alcance

- Empleados con rol (comprador, mecánico, piloto, administrador) y jerarquía.
- Modelos de vehículo, asignación de pilotos a vehículos con fechas.
- Catálogo de repuestos con categorías, unidades, fotos y fichas, compatibilidad por modelo y existencia mínima.
- Proveedores con sucursales, vendedores con historial de rotación y los repuestos que cada proveedor vende.
- Órdenes de compra con renglones, recepción al inventario y factura.
- Inventario como suma de movimientos, con ajustes y alerta de reposición.
- Diagnósticos, órdenes de trabajo con renglones de repuestos, y mantenimientos preventivos conectados con ambas.
- Registro de auditoría de los cambios importantes.

## Fuera del alcance

- Pagos, créditos y cuentas por pagar.
- Varias bodegas, costo promedio y reservas de inventario.
- Entregas parciales de compras.
- La app de pilotos (Expo) y los reportes de cobro: son otras partes del proyecto.
- Permisos finos por pantalla: Nelson indicó que no son prioridad; se usan las capacidades de `03-permisos.md`.

## Qué se conserva de lo ya construido

Flotas, vehículos y sus fotos, mantenimientos programados, roles y capacidades, pantalla de usuarios, diseño v2, animaciones y la capa de datos con modo de ejemplo. Los repuestos por vehículo, tal como están hoy, se reemplazan por el catálogo (ver `05-plan-de-migracion.md`).

## Criterio de terminado de toda la especificación

- Los ocho procesos de `02-procesos/` se pueden ejecutar de principio a fin desde la web, con los datos de ejemplo y con Supabase.
- La existencia de cualquier repuesto coincide con la suma de sus entradas y salidas.
- La prueba de seguridad (`pnpm security:check`) cubre cada tabla, vista y función nueva por rol.
- `docs/features.md` tiene una fila por función, marcada Hecho con su evidencia.
