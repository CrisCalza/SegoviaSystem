# Aceptación manual en modo Supabase (flota y mantenimiento)

Criterio de cierre de la conexión a Supabase. Se recorre en `pnpm dev` con `apps/web/.env.local` en `VITE_DATA_MODE=supabase` y `VITE_AUTH_MODE=supabase`, con las tres cuentas de prueba (las de `supabase/tests/.env.security`). Usa objetos que crees tú con un nombre como "Aceptación <fecha>" y bórralos al final; no edites ni borres datos de ejemplo.

Marca cada paso con el resultado. Si algo no coincide, anota la pantalla, la cuenta y el mensaje.

## Con las tres cuentas

| Paso                                                    | Resultado esperado                                                                        | Admin | Jefatura | Operario |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----- | -------- | -------- |
| Iniciar sesión con correo y contraseña                  | Entra a Flotas; la tarjeta de usuario muestra nombre y rol                                | [ ]   | [ ]      | [ ]      |
| Cerrar sesión y volver a entrar                         | Vuelve a la última pantalla pedida                                                        | [ ]   | [ ]      | [ ]      |
| Sesión expirada (cierra sesión en otra pestaña)         | La pestaña abierta vuelve al login con "Tu sesión expiró"                                 | [ ]   | [ ]      | [ ]      |
| Flotas                                                  | Cada tarjeta muestra su número de vehículos y los avisos de mantenimiento                 | [ ]   | [ ]      | [ ]      |
| Lista de vehículos                                      | Miniaturas de la foto principal; buscar, filtrar, ordenar y paginar sobreviven a recargar | [ ]   | [ ]      | [ ]      |
| Ficha → pestaña Repuestos                               | Muestra "Disponible con el catálogo de repuestos"                                         | [ ]   | [ ]      | [ ]      |
| Ver la tarjeta de circulación (vista previa y descarga) | Se abre; un archivo borrado muestra el aviso de error, no una imagen rota                 | [ ]   | [ ]      | [ ]      |

## Admin y Jefatura

| Paso                                                      | Resultado esperado                                                                               | Admin | Jefatura |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----- | -------- |
| Crear vehículo en una flota                               | Aparece en la lista con marca y modelo del catálogo                                              | [ ]   | [ ]      |
| Crear otro con la misma placa                             | "Ya existe un vehículo con la placa …" en el campo                                               | [ ]   | [ ]      |
| Editar datos y trasladar a otra flota                     | Cambia en la lista de las dos flotas                                                             | [ ]   | [ ]      |
| Subir tarjeta de circulación                              | Barra "subiendo", luego la miniatura                                                             | [ ]   | [ ]      |
| Reemplazar la tarjeta                                     | Se ve la nueva; en Storage ya no está la anterior                                                | [ ]   | [ ]      |
| Quitar la tarjeta                                         | Vuelve a "Sin tarjeta"; el archivo desaparece de Storage                                         | [ ]   | [ ]      |
| Subir y quitar la foto de la placa                        | Igual que la tarjeta                                                                             | [ ]   | [ ]      |
| Subir 2 fotos del camión                                  | La primera es la principal                                                                       | [ ]   | [ ]      |
| Marcar la segunda como principal                          | Cambia la miniatura en la lista                                                                  | [ ]   | [ ]      |
| Quitar la principal                                       | La más antigua pasa a principal; el archivo se borra                                             | [ ]   | [ ]      |
| Subir la foto 13                                          | "Ya hay 12 fotos, el máximo por vehículo."; no queda archivo suelto en Storage                   | [ ]   | [ ]      |
| Asignar piloto con fecha de hoy                           | Piloto actual con "desde hoy"                                                                    | [ ]   | [ ]      |
| Asignar con fecha futura                                  | "La fecha no es válida…"                                                                         | [ ]   | [ ]      |
| Terminar asignación                                       | El historial la cierra con la fecha de hoy                                                       | [ ]   | [ ]      |
| Programar mantenimiento cada 3 meses                      | Aparece como programado                                                                          | [ ]   | [ ]      |
| Editarlo                                                  | Cambia el título o la fecha                                                                      | [ ]   | [ ]      |
| Completarlo con kilometraje mayor al del vehículo         | Aviso con el siguiente mantenimiento y "Odómetro actualizado de … a …"                           | [ ]   | [ ]      |
| Intentar editar el completado                             | No ofrece editar; por la API respondería "ya no está programado"                                 | [ ]   | [ ]      |
| Cancelar el siguiente                                     | Queda cancelado; no se crea otro                                                                 | [ ]   | [ ]      |
| Eliminar un mantenimiento                                 | Desaparece del historial                                                                         | [ ]   | [ ]      |
| Empleados: alta con jefe, intento de ciclo, desactivar    | El ciclo responde "Ese jefe depende…"; el piloto con asignaciones no se borra                    | [ ]   | [ ]      |
| Catálogos: alta de modelo duplicado, borrar modelo en uso | "Ya existe…" y "Está en uso…"                                                                    | [ ]   | [ ]      |
| Eliminar el vehículo de prueba                            | Se va con sus fotos, tarjeta, placa, mantenimientos y asignaciones; Storage queda sin su carpeta | [ ]   | [ ]      |

## Solo Admin

| Paso                                                                      | Resultado esperado                                                                                                    | [ ] |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --- |
| Crear, editar y eliminar una flota vacía                                  | Funciona; una flota con vehículos no se deja eliminar y dice cuántos tiene                                            | [ ] |
| Usuarios: cambiar rol y activar o desactivar la cuenta inactiva de prueba | Cambia; desactivarte a ti como único Admin se rechaza                                                                 | [ ] |
| Empleado → vincular cuenta                                                | Solo el Admin ve la tarjeta "Cuenta de acceso"                                                                        | [ ] |
| "Borrar vehículos de ejemplo" en el menú                                  | Aparece solo si hay vehículos de ejemplo; **no lo confirmes** salvo que quieras borrar los datos de ejemplo de TSGDEV | [ ] |

## Lo que cada rol NO debe poder hacer

| Intento                                                      | Jefatura                                       | Operario                                                          |
| ------------------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------- |
| Ver "Nueva flota", editar o eliminar flotas                  | No aparece [ ]                                 | No aparece [ ]                                                    |
| Entrar a `/usuarios` por la dirección                        | "No tienes permiso para ver esta pantalla" [ ] | Igual [ ]                                                         |
| Ver "Borrar vehículos de ejemplo"                            | No aparece [ ]                                 | No aparece [ ]                                                    |
| Crear, editar o eliminar vehículos; "Trasladar a otra flota" | Puede (es de su rol)                           | No aparecen los botones [ ]                                       |
| Quitar tarjeta, placa o fotos                                | Puede                                          | No aparece "Quitar"; sí puede subir y reemplazar [ ]              |
| Asignar o terminar pilotos                                   | Puede                                          | No aparecen los botones [ ]                                       |
| Eliminar mantenimientos                                      | Puede                                          | No aparece "Eliminar"; sí programa, edita, completa y cancela [ ] |
| Empleados y Catálogos: crear, editar, borrar                 | Puede                                          | Solo lectura [ ]                                                  |

Las mismas negativas se comprueban por la API, sin la interfaz, en `pnpm security:check` y `pnpm test:supabase`.

## Compras e inventario (Fase C, después de aplicar sus migraciones)

Estas filas quedan para siempre en el libro de inventario: hazlas una sola vez, con un repuesto de prueba que crees tú. Con cada rol que tenga la casilla, una orden propia: recibir es Admin, Jefatura y Operario (`purchases.receive`); ajustar, Admin y Jefatura (`inventory.adjust`).

| Paso                                                        | Resultado esperado                                                                       | Admin | Jefatura | Operario                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----- | -------- | ------------------------ |
| Crear una orden, agregar un renglón y enviarla              | Pasa a Enviada; el total es la suma de los renglones                                     | [ ]   | [ ]      | [ ]                      |
| Recibirla con número de factura y su archivo                | Recibida; la existencia sube exactamente en la cantidad; la factura se ve desde la orden | [ ]   | [ ]      | [ ]                      |
| Recibir otra orden del mismo proveedor con la misma factura | "Esa factura de este proveedor ya se registró…"                                          | [ ]   |          |                          |
| Anular una orden enviada                                    | Anulada con el motivo; la existencia no cambia                                           | [ ]   | [ ]      | No aparece "Anular" [ ]  |
| Ajustar −1 con motivo                                       | Queda en el libro con su motivo                                                          | [ ]   | [ ]      | No aparece "Ajustar" [ ] |
| Ajustar más de lo que hay                                   | "La existencia quedaría negativa."                                                       | [ ]   | [ ]      | No aparece "Ajustar" [ ] |

## Diagnósticos y órdenes de trabajo (Fase D, después de aplicar sus migraciones)

Aprobar deja un diagnóstico que ya no se borra y cerrar escribe salidas en el libro de inventario: hazlo una sola vez, con un vehículo y un repuesto de prueba que crees tú. Aprobar es Admin y Jefatura (`diagnoses.approve`); cerrar es Admin, Jefatura y Operario (`workorders.close`), cada uno con su propia orden.

| Paso                                                            | Resultado esperado                                                                                                                | Admin | Jefatura | Operario                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----- | -------- | ------------------------- |
| Registrar un diagnóstico desde la ficha y agregar dos repuestos | Abierto; cada repuesto muestra su existencia y "Faltan N" si no alcanza                                                           | [ ]   | [ ]      | [ ]                       |
| Rechazar con motivo "No"                                        | "Escribe el motivo del rechazo (al menos 5 caracteres)."                                                                          | [ ]   | [ ]      | No aparece "Rechazar" [ ] |
| Aprobar con un repuesto sin existencia                          | Enlaces a la orden de trabajo y a la compra en borrador; la compra dice "Comprador asignado automáticamente: revisar y reasignar" | [ ]   | [ ]      | No aparece "Aprobar" [ ]  |
| Iniciar la orden y cerrarla con un kilometraje menor al actual  | "El kilometraje no puede ser negativo ni menor al actual del vehículo."                                                           | [ ]   | [ ]      | [ ]                       |
| Cerrar sin existencia suficiente                                | Lista "Falta existencia para cerrar:" con cada repuesto; nada cambia                                                              | [ ]   | [ ]      | [ ]                       |
| Recibir la compra y cerrar la orden                             | Cerrada; la existencia baja en cada cantidad; el diagnóstico queda Cerrado; la ficha muestra el Historial de repuestos            | [ ]   | [ ]      | [ ]                       |
| Anular y eliminar una orden manual                              | Anulada y luego eliminada                                                                                                         | [ ]   | [ ]      | No aparecen [ ]           |

## Mantenimiento con tipo, baja de vehículos y auditoría (Fase E, después de aplicar sus migraciones)

| Paso                                                                           | Resultado esperado                                                       | Admin | Jefatura                  | Operario                           |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ----- | ------------------------- | ---------------------------------- |
| Catálogos → Tipos de mantenimiento → Repuestos sugeridos de "Cambio de aceite" | Lista los repuestos; se agregan y quitan                                 | [ ]   | [ ]                       | No aparece el botón [ ]            |
| Programar un mantenimiento eligiendo el tipo                                   | Propone título y repetición del tipo                                     | [ ]   | [ ]                       | [ ]                                |
| "Crear orden de trabajo" en ese mantenimiento                                  | Orden con los repuestos sugeridos; compra en borrador si falta algo      | [ ]   | [ ]                       | No aparece [ ]                     |
| Repetir "Crear orden de trabajo" en el mismo mantenimiento                     | "Este mantenimiento ya tiene una orden de trabajo abierta."              | [ ]   |                           |                                    |
| Cerrar esa orden                                                               | El mantenimiento queda Hecho y aparece el siguiente con el mismo tipo    | [ ]   | [ ]                       | [ ]                                |
| Eliminar un vehículo con una orden de trabajo                                  | Explica que tiene historial y ofrece "Marcar como fuera de servicio"     | [ ]   | [ ]                       | No aparece "Eliminar vehículo" [ ] |
| Crear una orden a mano para un vehículo fuera de servicio                      | No aparece en la lista de vehículos del formulario                       | [ ]   | [ ]                       |                                    |
| Auditoría                                                                      | Muestra el alta, el cambio de estado y la baja con quién y cuándo        | [ ]   | No aparece en el menú [ ] | No aparece en el menú [ ]          |
| Tablero de Flotas                                                              | "Repuestos bajo el mínimo" y "Órdenes de trabajo abiertas" con su enlace | [ ]   | [ ]                       | [ ]                                |

## Repuestos compatibles en la ficha (VEH-11)

Con `VITE_DATA_MODE=supabase`, en un vehículo cuyo modelo tenga repuestos compatibles (con el seed recargado, cualquiera). Agregar deja filas en `part_compatibility`, que se quitan sin rastro (Admin o Jefatura, "Quitar de compatibles").

| Paso                                                                            | Resultado esperado                                                                       | Admin | Jefatura | Operario                |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----- | -------- | ----------------------- |
| Ficha → pestaña "Compatibles"                                                   | Título "Repuestos compatibles" y la nota "aplica a los N vehículos …" con el conteo real | [ ]   | [ ]      | [ ]                     |
| Revisar la tabla                                                                | Existencia, mínimo, estado y precio más bajo coinciden con Inventario y Proveedores      | [ ]   | [ ]      | [ ]                     |
| Filtro "Solo bajo el mínimo" y una búsqueda; recargar                           | La URL lleva `mostrar=bajo` y `buscar=`; se conservan al recargar                        | [ ]   | [ ]      | [ ]                     |
| "Agregar repuestos compatibles": dos repuestos y "Usar el año de este vehículo" | El resumen avisa que afecta a todo el modelo; aparecen con el año                        | [ ]   | [ ]      | [ ]                     |
| Abrir otro vehículo del mismo modelo                                            | Muestra los mismos repuestos si su año está en el rango                                  | [ ]   | [ ]      | [ ]                     |
| "Quitar de compatibles" en uno de los agregados                                 | La confirmación avisa que se quita para todo el modelo; desaparece                       | [ ]   | [ ]      | No aparece el botón [ ] |
| Retirar lo agregado en este paso                                                | Quitar los repuestos agregados (Admin o Jefatura)                                        | [ ]   | [ ]      |                         |

## Flujos que dejan rastro permanente: dónde se prueban

`pnpm security:check` y `pnpm test:supabase` no reciben compras, no ajustan el inventario, no aprueban diagnósticos ni cierran órdenes en TSGDEV: dejarían filas que nadie puede borrar (libro de inventario, auditoría, diagnóstico aprobado). En TSGDEV prueban las negativas por rol y los estados protegidos. El éxito de cada flujo se prueba en PGlite y aquí, a mano:

| Flujo                                            | Quién puede               | PGlite                               | Esta lista                                                                                                               |
| ------------------------------------------------ | ------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Recibir una compra (`receive_purchase_order`)    | Admin, Jefatura, Operario | `phase-c.test.ts`                    | Fase C, "Recibirla…" (las tres casillas)                                                                                 |
| Ajustar el inventario (`adjust_inventory`)       | Admin, Jefatura           | `phase-c.test.ts`                    | Fase C, "Ajustar −1…" y "Ajustar más de lo que hay" (Operario: no aparece)                                               |
| Aprobar un diagnóstico (`approve_diagnosis`)     | Admin, Jefatura           | `phase-d.test.ts`                    | Fase D, "Aprobar con un repuesto sin existencia" (Operario: no aparece)                                                  |
| Cerrar una orden de trabajo (`close_work_order`) | Admin, Jefatura, Operario | `phase-d.test.ts`, `phase-e.test.ts` | Fase D, "Cerrar sin existencia…" y "Recibir la compra y cerrar la orden"; Fase E, "Cerrar esa orden" (las tres casillas) |

## Los cinco casos que `pnpm test:supabase` omite en TSGDEV, paso a paso

Ninguno se puede ejecutar contra TSGDEV sin dejar rastro permanente, así que el contrato los omite allí (se prueban en la capa de ejemplo y en PGlite):

| Caso del contrato                                          | Por qué no corre en TSGDEV                                                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Recibir una compra (`receive_purchase_order`)              | Escribe entradas en `inventory_movements`, que nadie puede borrar, y la compra recibida ya no se borra                            |
| Ajustar el inventario (`adjust_inventory`)                 | Escribe un movimiento de ajuste permanente                                                                                        |
| Aprobar un diagnóstico con faltantes (`approve_diagnosis`) | Un diagnóstico aprobado no se borra (la política de borrado solo admite abiertos o rechazados), y su vehículo queda con historial |
| Cerrar una orden con existencia (`close_work_order`)       | Escribe salidas permanentes en el libro y la orden cerrada no se borra                                                            |
| Repuesto con movimientos no se borra (`in_use`)            | Necesita un movimiento de inventario, que es permanente                                                                           |

Hazlos una sola vez, a mano, con objetos de prueba propios cuyo nombre empiece por **"Aceptación "** (repuesto `ACEP-01` "Aceptación aceite", un vehículo con código `ACEP1`, un proveedor "Aceptación proveedor"), con `VITE_DATA_MODE=supabase` y `VITE_AUTH_MODE=supabase`. Cada rol usa su propio documento.

### 1. Recibir una compra (Admin, Jefatura y Operario)

1. Compras → Nueva orden de compra: proveedor "Aceptación proveedor", un renglón de `ACEP-01` por 3 unidades a $10 → Enviar con la fecha de hoy.
2. Recibir: número de factura `ACEP-F-<rol>` y el archivo de la factura (PNG o PDF).
3. **Esperado:** la orden queda Recibida; Inventario → `ACEP-01` muestra una entrada "Compra" de +3; la existencia sube exactamente 3; la factura se abre desde la orden.
4. Recibir otra orden del mismo proveedor con la misma factura: "Esa factura de este proveedor ya se registró en otra orden."

### 2. Ajustar el inventario (Admin y Jefatura; el Operario no ve "Ajustar")

1. Inventario → `ACEP-01` → Ajustar −1 con el motivo "Aceptación: conteo".
2. **Esperado:** un movimiento "Ajuste" de −1 con su motivo y la existencia baja 1.
3. Ajustar −999: "La existencia quedaría negativa." y no cambia nada.
4. Con el Operario: la acción "Ajustar" no aparece.

### 3. Aprobar un diagnóstico con faltantes (Admin y Jefatura; el Operario no ve "Aprobar")

1. Ficha de `ACEP1` → Registrar diagnóstico "Aceptación: ruido en frenos", con `ACEP-01` por más de lo que hay en existencia.
2. Aprobar con un mecánico activo.
3. **Esperado:** enlaces a la orden de trabajo (OT-…) y a una compra en borrador con la cantidad faltante, cuyas notas dicen "Comprador asignado automáticamente: revisar y reasignar". El diagnóstico queda Aprobado.
4. Con el Operario: "Aprobar" y "Rechazar" no aparecen. Con Jefatura, rechazar otro diagnóstico con el motivo "No": "Escribe el motivo del rechazo (al menos 5 caracteres)."

### 4. Cerrar una orden con existencia (Admin, Jefatura y Operario)

1. Abre la orden del paso 3 (o una manual con `ACEP-01` por 1). Si falta existencia, recibe antes la compra en borrador del paso 3.
2. Iniciar → Cerrar orden con un kilometraje menor al actual: "El kilometraje no puede ser negativo ni menor al actual del vehículo."
3. Cerrar con el kilometraje actual o mayor y una nota.
4. **Esperado:** la orden queda Cerrada; Inventario → `ACEP-01` muestra una salida "Orden de trabajo" por cada renglón; el diagnóstico de origen queda Cerrado; la ficha de `ACEP1` → Historial de repuestos muestra el renglón.

### 5. Un repuesto con movimientos no se borra (Admin y Jefatura)

1. Repuestos → `ACEP-01` → Eliminar.
2. **Esperado:** "Está en uso y no se puede eliminar." y se ofrece desactivarlo. El repuesto sigue con sus movimientos.

### Cómo limpiar lo que dejan

- **No se puede borrar** (es historial por diseño): los movimientos de inventario, las compras recibidas, las órdenes cerradas, los diagnósticos aprobados y las filas de auditoría.
- **Se retira desde la app:** desactiva el repuesto `ACEP-01` (Repuestos → Desactivar), marca `ACEP1` como fuera de servicio (Eliminar vehículo → "Marcar como fuera de servicio") y desactiva "Aceptación proveedor".
- **Se borra desde la app:** las compras en borrador o anuladas, las órdenes abiertas o anuladas y los diagnósticos abiertos o rechazados que hayan sobrado.
- El prefijo "Aceptación " no es "Seguridad " ni "Contrato ": las pruebas automáticas no lo toman como restos ni lo tocan.
