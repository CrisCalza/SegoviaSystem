# Traspaso: rediseño v2

Estado al terminar la **Fase 1 (composición del rediseño v2)**. La Fase 2 (animaciones) y la Fase 3 (verificación ampliada) no han empezado.

La app sigue en modo demostración (`VITE_DATA_MODE=mock`). No se cambió la capa de datos, las interfaces de `src/data`, la base de datos ni Supabase.

## Qué se hizo

| Área               | Cambio                                                                                                                                                                                                                                                                                                            | Archivos principales                                                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tokens             | Fondo de la app `#F7F8FA` (`canvas`); tamaños del logo (148 px), la miniatura (64 × 44) y la foto principal (320 px); radio y utilidades `plate` / `plate-lg`; utilidad `stretched-link`                                                                                                                          | `src/styles/theme.css`                                                                                                                                                                                           |
| Componentes base   | `StatCard`, `FilterChip`, `PlateTag`, `Avatar`; `PageHeader` acepta una etiqueta junto al título                                                                                                                                                                                                                  | `src/components/ui/*`, `src/lib/initials.ts`                                                                                                                                                                     |
| Barra lateral      | Logo de 148 px, elementos de 44 px y tarjeta de usuario con iniciales, nombre, rol y Cerrar sesión. El móvil se comporta igual                                                                                                                                                                                    | `src/components/layout/*`                                                                                                                                                                                        |
| Panel de flotas    | Fila de cuatro resúmenes; tarjetas con ícono, dueño, conteo, barra de vehículos al día, "N al día y M con aviso", etiquetas y "Ver vehículos →"; toda la tarjeta es un enlace; tarjeta punteada "Nueva flota"                                                                                                     | `src/features/fleets/FleetCard.tsx`, `FleetSummary.tsx`, `NewFleetTile.tsx`, `fleet-summary.ts`                                                                                                                  |
| Lista de vehículos | Primera columna con miniatura, código y marca con modelo; placa con aspecto de placa; chips con contadores                                                                                                                                                                                                        | `src/features/vehicles/VehiclesPage.tsx`, `VehicleThumbnail.tsx`, `vehicle-query.ts`                                                                                                                             |
| Ficha del vehículo | Placa y estado en el encabezado; aviso rojo de mantenimiento vencido con "Marcar como hecho"; pestañas con subrayado de 3 px; fotos (grande, tira, casilla para agregar) junto a "Datos del vehículo" (placa grande, filas, "Editar datos" en una ventana); abajo la tarjeta de circulación y la foto de la placa | `VehicleDetailPage.tsx`, `VehiclePhotosPanel.tsx`, `VehicleInfoCard.tsx`, `EditVehicleModal.tsx`, `OverdueAlert.tsx`, `CirculationCardPanel.tsx`, `PlateImagePanel.tsx`, `src/features/files/useImagePicker.tsx` |
| `/diseno`          | Sección "Diseño v2" con todos los componentes nuevos y el color `canvas`                                                                                                                                                                                                                                          | `src/pages/design/V2Section.tsx`                                                                                                                                                                                 |
| Documentación      | `CLAUDE.md` (tokens y reglas v2) y `docs/decisions.md` (88 a 98)                                                                                                                                                                                                                                                  |                                                                                                                                                                                                                  |

## Decisiones aprobadas

1. Tarjeta de flota entera como enlace con el patrón "stretched link"; Editar y Eliminar siguen siendo botones (decisión 89).
2. "Datos del vehículo" en solo lectura; "Editar datos" abre el mismo formulario en una ventana (decisión 94).
3. Chips: Todos, Disponibles, En taller, Fuera de servicio y "Con mantenimiento vencido" como interruptor aparte (decisión 92).
4. "Próximos en 15 días" en azul solo en el resumen (decisión 91).

## Estado de las pruebas

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (210 pruebas) y `pnpm build`: en verde.
- `pnpm e2e` (Chromium real): 33 pasan y 3 se omiten (las capturas de `/diseno`, que necesitan `E2E_BASE_URL` con `pnpm dev`). Se actualizaron los selectores de `features.spec.ts`, `vehicle-photos.spec.ts` y `screenshots.spec.ts` al diseño nuevo, y GEN-01 comprueba el fondo `#F7F8FA`, las tarjetas blancas, el logo de 148 px y los elementos de 44 px.
- Pruebas nuevas: `fleet-summary.test.ts`, `vehicle-filters.test.ts`, `v2-components.test.tsx`, `CardExpiryBadge.test.tsx`, `initials.test.ts`, más casos en las pruebas de flotas, lista y ficha.
- Capturas regeneradas en `docs/screenshots/` (360, 768 y 1280 px), entre ellas `*-fleets.png`, `*-vehicles.png`, `*-vehicle-detail.png` y la nueva `*-vehicle-edit.png`.

## Pendientes

**Fase 2: animaciones** (plan aprobado), con estas precisiones:

- Tokens `--dur-fast`, `--dur-base`, `--dur-slow`, `--ease-out` y los específicos; solo `transform` y `opacity`; `prefers-reduced-motion` sin movimiento; la única animación infinita es la de los esqueletos.
- Modal y ConfirmDialog: el **mismo camino de cierre** con espera de 140 ms para Cancelar, Escape y clic en el fondo; el foco vuelve al elemento que las abrió; con movimiento reducido se cierran al instante.
- La entrada de páginas depende **solo del pathname**: filtros, búsqueda, pestaña u orden en la URL no repiten la animación ni hacen parpadear la lista.
- El resto: escalonado de listas, elevación de tarjetas enlace, presión de botones, indicador de pestañas con `ResizeObserver`, barra de progreso desde cero, esqueletos, avisos, contador de cifras, galería, menú móvil y cambio de ruta.

**Fase 3: verificación**

- Prueba de Playwright para el movimiento reducido, el foco visible, el contraste de 4.5:1 y el CLS con la CPU limitada.
- `docs/features.md`: ampliar GEN-01 con el diseño v2 y agregar GEN-06 (animaciones) y GEN-07 (panel de flotas con resumen), con su estado y evidencia.
- Capturas finales y decisiones.

## Cómo verlo

```bash
pnpm dev
```

Abre http://localhost:5173, entra con cualquier correo y contraseña (en modo demostración no se validan) y revisa:

- `/flotas`: resumen, tarjetas y "Nueva flota";
- una flota: chips y tabla;
- un vehículo: aviso de vencido (por ejemplo F1-002), fotos, "Datos del vehículo" y "Editar datos";
- `/diseno`: sección "Diseño v2".

Para ver el móvil y la tablet, usa las herramientas del navegador con 360 y 768 px.
