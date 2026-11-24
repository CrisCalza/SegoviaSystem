# Traspaso: rediseño v2

Este documento describe el estado al terminar la **Fase 2 (animaciones)** y sus verificaciones pendientes, que vino después de la Fase 1 (composición). La **Fase 3** será la de roles y permisos del prompt original y todavía no empieza: espera a que el usuario escriba "continúa con la Fase 3".

La app sigue en modo demostración (`VITE_DATA_MODE=mock`). En las Fases 1 y 2 no se tocaron la capa de datos, las interfaces de `src/data`, la base de datos ni Supabase, y no se ejecutó nada contra TSGDEV.

## Fase 1: composición (resumen)

- **Base visual:** fondo de la app `#F7F8FA`, logo lateral de 148 px y tarjeta de usuario.
- **Flotas:** resumen de cuatro cifras, tarjetas de flota que son enlaces y la tarjeta punteada "Nueva flota".
- **Lista de vehículos:** chips con contadores, una primera columna con miniatura y placas con aspecto de placa.
- **Ficha del vehículo:** aviso de mantenimiento vencido, galería, "Datos del vehículo" con "Editar datos" en una ventana, y la tarjeta de circulación con su vencimiento.

Detalles en `docs/decisions.md` (88 a 98).

## Fase 2: qué se hizo

| Animación                     | Comportamiento                                                                                                                                                                                                  | Archivos principales                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Base                          | Tokens `--dur-*`, `--ease-out` y `--stagger`; animaciones; regla global de movimiento reducido                                                                                                                  | `src/styles/theme.css`, `src/lib/reduced-motion.ts`, `src/hooks/usePrefersReducedMotion.ts` |
| Ventanas y menú móvil         | Un solo camino de cierre (Cancelar, Escape, fondo) con salida de 140 ms y su último contenido; el foco vuelve al botón que la abrió; entrada de 180 ms (sube 16 px en móvil); menú desde la izquierda en 220 ms | `useAnimatedDialog.ts`, `Frozen.tsx`, `Modal.tsx`, `MobileNav.tsx`                          |
| Botones y tarjetas enlace     | Presión al 98% en 120 ms; tarjeta de flota y "Nueva flota" suben 3 px con borde azul en 160 ms                                                                                                                  | `button-classes.ts`, `FleetCard.tsx`, `NewFleetTile.tsx`                                    |
| Pestañas                      | Indicador azul que se desliza en 200 ms, medido con `ResizeObserver`                                                                                                                                            | `Tabs.tsx`                                                                                  |
| Barras de progreso            | `scaleX` desde cero en 600 ms al montarse                                                                                                                                                                       | `ProgressBar.tsx`                                                                           |
| Esqueletos                    | En listas, tarjetas, ficha, vista previa, autenticación y router; visibles después de 150 ms (`SKELETON_DELAY_MS`)                                                                                              | `Skeleton.tsx`, `FleetsSkeleton.tsx`, `VehicleDetailSkeleton.tsx`                           |
| Avisos                        | Entran desde la derecha en 220 ms, se van a los 4 s con fundido de 160 ms y se pausan con el cursor o el foco                                                                                                   | `Toast.tsx`                                                                                 |
| Cifras del panel              | Cuentan desde cero en 600 ms una vez por visita                                                                                                                                                                 | `lib/count-up.ts`, `useCountUp.ts`, `StatCard.tsx`, `FleetSummary.tsx`                      |
| Galería                       | Fundido cruzado de 200 ms en la foto grande; acercamiento de 180 ms en la vista ampliada                                                                                                                        | `useCrossfade.ts`, `VehiclePhotosPanel.tsx`, `FilePreviewModal.tsx`                         |
| Entrada de páginas y de rutas | Fundido de 160 ms y bloques escalonados, solo al cambiar el pathname; filas y tarjetas escalonadas solo la primera vez que aparecen en la visita                                                                | `RouteContent.tsx`, `AppLayout.tsx`, `useFirstAppearance.ts`, `lib/motion.ts`, `Table.tsx`  |
| `/diseno`                     | Bloque "Movimiento" con botones para repetir cada animación                                                                                                                                                     | `src/pages/design/MotionSection.tsx`                                                        |

## Decisiones aprobadas (Fase 2)

1. Durante la salida, la ventana muestra su último contenido.
2. "Una vez por visita": el contador y el escalonado se reproducen al entrar a la ruta, no al filtrar ni al volver a cargar datos.
3. Los avisos duran 4 s y se pausan con el cursor o el foco.
4. Se permiten las transiciones de color.
5. También se quitaron los indicadores giratorios de `RequireAuth`, del router y de la vista previa.
6. Los esqueletos esperan unos 150 ms, para que no haya destello con los datos de ejemplo.

Detalle en `docs/decisions.md` (99 a 108) y reglas en `CLAUDE.md` (sección "Movimiento (v2)").

## Estado de las pruebas

- **Chequeos:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (242 pruebas) y `pnpm build` pasan.
- **Playwright** (`pnpm e2e`, Chromium real): pasan 38 y se omiten 3, las capturas de `/diseno`, que necesitan `E2E_BASE_URL` con `pnpm dev`.
- **Verificaciones de la Fase 2 en Playwright** (`features.spec.ts`, ayudas en `e2e/motion.ts`):
  - `GEN-05` mide el contraste de todo texto visible sobre su fondo real (≥ 4.5:1) en flotas, lista, ficha, repuestos, mantenimientos, "Editar datos", una confirmación y el menú móvil, y comprueba que la sonda de verdad lee la página.
  - `GEN-05` también revisa el foco visible alrededor de la tarjeta de flota entera y que el foco vuelve al botón que abrió la ventana al cerrarla con Escape, Cancelar o el fondo.
  - `GEN-06` comprueba que las animaciones corren con movimiento normal y que con `reducedMotion: 'reduce'` no hay ninguna de más de 0.01 ms, la tarjeta no sube, el botón no se reduce, las cifras salen finales y la ventana se cierra sin `data-closing`.
  - `GEN-06` mide CLS 0.000 en flotas, lista, ficha y mantenimientos con la CPU 4 veces más lenta.
  - `GEN-07` cubre el panel de flotas con resumen.
  - Las capturas de evidencia (`feature-*.png`) ahora esperan a que terminen las animaciones.
- **`docs/features.md`:** GEN-01 actualizado al diseño v2; GEN-05, GEN-06 y GEN-07 en **Hecho** con su evidencia.
- **Capturas:** `screenshots.spec.ts` ahora usa movimiento reducido para que salgan quietas. Están regeneradas en `docs/screenshots/`.
- **Pruebas nuevas de Vitest:**
  - las ventanas siguen abiertas 140 ms por los tres caminos de cierre, devuelven el foco y se cierran al instante con movimiento reducido;
  - el indicador de pestañas;
  - la barra de progreso;
  - la espera de 150 ms de los esqueletos;
  - el tiempo y la pausa de los avisos;
  - el contador;
  - el fundido cruzado;
  - el escalonado;
  - la entrada que no se repite al cambiar la URL de búsqueda;
  - las filas que no se animan después de un filtro.
- **Tiempos de las pruebas:** se subieron los tiempos máximos de Vitest (decisión 108). Causa, medida sin cambiar lógica:
  - _Prueba de esquema (`rls_auto_enable`)_: crea su propia base PGlite. `PGlite.create()` (compilar el WebAssembly de Postgres e `initdb`) tarda unos 5.2 s; las cinco migraciones y el seed, solo 0.3 s. Por eso esa prueba sola ya pasa del límite de 5 s por defecto; el `beforeAll` de la misma suite ya tenía 60 s por lo mismo.
  - _Repuestos: búsqueda y fechas_ (3.2 s sola): la primera carga de la tabla toma 1.3 s y escribir el código letra por letra con `user.type`, 1 s. Cada tecla actualiza la URL, el router navega y la tabla se vuelve a filtrar y pintar.
  - _Repuestos: dos adjuntos_ (3.1 s sola): escribir 45 caracteres en el formulario toma 1.3 s (cada tecla vuelve a pintar el formulario y el total en vivo). Guardar toma 1.2 s, porque escribe el repuesto y dos archivos en `fake-indexeddb`, que es JavaScript puro y copia cada archivo.
  - _Con toda la suite_: 12 procesos en paralelo, cada uno con su jsdom (el 47% del tiempo total es preparar el entorno), comparten la CPU con la compilación de PGlite. Esas pruebas se estiran 1.7 veces y pasan de 5 s; los `findBy` de 1 s también se quedaban cortos.

## Pendientes

**Fase 3: roles y permisos** del prompt original. No ha empezado; espera a que el usuario escriba "continúa con la Fase 3".

Las verificaciones del plan v2 (movimiento reducido, foco, contraste, CLS, GEN-06 y GEN-07) ya están hechas.

## Cómo verlo

```bash
pnpm dev
```

Abre http://localhost:5173, entra con cualquier correo y contraseña (en modo demostración no se validan) y revisa:

- `/flotas`: las cifras cuentan, las tarjetas entran escalonadas y suben al pasar el cursor;
- una flota: las filas entran escalonadas, pero cambiar chips, búsqueda u orden no repite nada;
- un vehículo (por ejemplo F1-002): indicador de pestañas, fundido entre fotos al tocar una miniatura, vista ampliada y "Editar datos" (ventana con entrada y salida);
- en 360 px: el menú móvil entra desde la izquierda y las ventanas suben desde abajo;
- `/diseno`: sección "Movimiento" con botones "Repetir".

Para ver el movimiento reducido, activa "Emular prefers-reduced-motion: reduce" en las herramientas del navegador (Rendering) o "Efectos de animación" desactivado en Windows. Para ver los esqueletos, limita la red o la CPU en las herramientas del navegador.
