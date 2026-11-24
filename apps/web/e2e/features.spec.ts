import { expect, test, type Page } from '@playwright/test';
import {
  countStoredFiles,
  expectNoHorizontalScroll,
  makeJpeg,
  makePlatePng,
  resetDemoData,
  SCREENSHOTS,
  signIn,
  WIDTHS,
} from './helpers';
import {
  animationsDuring,
  contrastProblems,
  layoutShift,
  trackLayoutShifts,
  visibleAnimations,
} from './motion';

/**
 * Walks docs/features.md in real Chromium: one test per feature ID (titles start with the ID).
 * ACC-*, ROL-01 and USR-01 run with the demo login (sample accounts, password demo1234).
 * Evidence screenshots go to docs/screenshots/feature-<ID>.png.
 */

const FLEET_1 = '/flotas/fleet-1/vehiculos';
const VEHICLE = '/vehiculos/veh-1-01';

async function evidence(page: Page, id: string) {
  await page.evaluate(() => document.fonts.ready);
  // Capture the settled page: no entry, fade or dialog animation half-way (skeleton pulses,
  // the only infinite animation, are ignored), and the 600 ms count-up finished.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity,
      ),
  );
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SCREENSHOTS}/feature-${id}.png` });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

test('FLO-01 fleets with name, owner and vehicle count', async ({ page }) => {
  await page.goto('/flotas');
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Flota 1');
  await expect(cards.nth(0)).toContainText('Transportes Ejemplo Uno');
  await expect(cards.nth(0)).toContainText('19 vehículos');
  await expect(cards.nth(1)).toContainText('6 vehículos');
  await evidence(page, 'FLO-01');
});

test('FLO-02 create, edit and delete fleets; a fleet with vehicles cannot be deleted', async ({
  page,
}) => {
  await page.goto('/flotas');
  await page.getByRole('button', { name: 'Nueva flota', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nueva flota' });
  await form.getByRole('button', { name: 'Crear' }).click();
  await expect(form.getByText('Este campo es obligatorio').first()).toBeVisible();
  await form.getByLabel('Nombre').fill('Flota 3');
  await form.getByLabel('Dueño').fill('Dueño de prueba');
  await form.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Flota 3' })).toContainText(
    '0 vehículos',
  );

  await page.getByRole('button', { name: 'Editar Flota 3' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar flota' });
  await edit.getByLabel('Nombre').fill('Flota Tres');
  await edit.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Flota Tres' })).toBeVisible();

  await page.getByRole('button', { name: 'Eliminar Flota 1' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('todavía tiene 19 vehículos');
  await evidence(page, 'FLO-02');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Eliminar Flota Tres' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
});

test('FLO-03 overdue and due-soon maintenance alerts on each fleet', async ({ page }) => {
  await page.goto('/flotas');
  const alerts = page.getByRole('group', { name: 'Mantenimientos' });
  await expect(alerts.nth(0)).toContainText('2 vencidos');
  await expect(alerts.nth(0)).toContainText('3 próximos (15 días)');
  await expect(alerts.nth(1)).toContainText('0 vencidos');
  await evidence(page, 'FLO-03');
});

test('VEH-01 vehicle list: search, status filter, sort and pagination', async ({ page }) => {
  await page.goto(FLEET_1);
  const rows = page.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(11); // header + 10
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page).toHaveURL(/pagina=2/);
  await expect(rows).toHaveCount(10); // header + 9

  await page.getByLabel('Buscar').fill('hino');
  await expect(page).toHaveURL(/q=hino/);
  await expect(rows.nth(1)).toContainText('Hino');

  await page.getByLabel('Buscar').fill('');
  await page
    .getByRole('group', { name: 'Filtrar vehículos' })
    .getByRole('button', { name: /^En taller \d+$/ })
    .click();
  await expect(page).toHaveURL(/estado=in_shop/);
  // Wait for the filtered table itself (the URL changes before the table re-renders).
  await expect
    .poll(async () => {
      const texts = (await rows.allTextContents()).slice(1);
      return texts.length > 0 && texts.every((t) => t.includes('En taller'));
    })
    .toBe(true);

  await page.getByRole('button', { name: /^Año/ }).click();
  await expect(page).toHaveURL(/orden=year/);
  await evidence(page, 'VEH-01');
});

test('VEH-02 switch fleet without going back', async ({ page }) => {
  await page.goto(FLEET_1);
  await page.getByLabel('Cambiar de flota').selectOption({ label: 'Flota 2' });
  await expect(page).toHaveURL(/\/flotas\/fleet-2\/vehiculos/);
  await expect(page.getByRole('heading', { name: 'Flota 2', level: 1 })).toBeVisible();
});

test('VEH-03 create a vehicle with unique plate and internal code', async ({ page }) => {
  await page.goto(FLEET_1);
  await page.getByRole('button', { name: 'Nuevo vehículo' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo vehículo' });
  await dialog.getByLabel(/Código interno/).fill('f1-001');
  await dialog.getByLabel(/^Placa/).fill('c-100137');
  await dialog.getByLabel(/Marca/).fill('Isuzu');
  await dialog.getByLabel(/Modelo/).fill('NPR');
  await dialog.getByLabel(/Año/).fill('2022');
  await dialog.getByLabel(/^Tipo/).selectOption({ label: 'Camión' });
  await dialog.getByLabel(/Combustible/).selectOption({ label: 'Diésel' });
  await dialog.getByLabel(/Kilometraje/).fill('1000');
  await dialog.getByRole('button', { name: 'Crear' }).click();
  await expect(dialog.getByText('Ya existe un vehículo con la placa C-100137')).toBeVisible();
  await evidence(page, 'VEH-03');

  await dialog.getByLabel(/Código interno/).fill('F1-099');
  await dialog.getByLabel(/^Placa/).fill('C-999999');
  await dialog.getByRole('button', { name: 'Crear' }).click();
  await expect(dialog).toBeHidden();
  // Opens the new vehicle's record.
  await expect(page.getByRole('heading', { name: 'C-999999', level: 1 })).toBeVisible();
});

test('VEH-04 vehicle record with every field', async ({ page }) => {
  await page.goto(VEHICLE);
  const card = page.getByRole('region', { name: 'Datos del vehículo' });
  await card.getByRole('button', { name: 'Editar datos' }).click();
  const form = page.getByRole('dialog', { name: 'Editar datos del vehículo' });
  for (const label of [
    /Código interno/,
    /^Placa/,
    /bastidor/,
    /^Marca/,
    /^Modelo/,
    /^Año/,
    /^Color/,
    /^Tipo/,
    /Combustible/,
    /Kilometraje/,
    /^Estado/,
    /^Notas/,
    /^Flota/,
  ]) {
    await expect(form.getByLabel(label)).toBeVisible();
  }
  await form.getByLabel(/^Color/).fill('Rojo');
  await form.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados')).toBeVisible();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(card.getByText('Rojo', { exact: true })).toBeVisible();
  await evidence(page, 'VEH-04');
});

test('VEH-05 circulation card: upload, view, replace, delete, with expiry notice', async ({
  page,
}) => {
  await page.goto(VEHICLE);
  const card = page.getByRole('region', { name: 'Tarjeta de circulación' });
  await expect(card.getByText(/Vence el \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  await page.getByTestId('card-file-input').setInputFiles(await makeJpeg(page, 'tarjeta.jpg', 30));
  await expect(
    card.getByRole('img', { name: /Tarjeta de circulación del vehículo/ }),
  ).toBeVisible();
  await page.getByTestId('card-file-input').setInputFiles({
    name: 'tarjeta.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await expect(card.getByText('tarjeta.pdf')).toBeVisible();
  await expect(card.getByRole('link', { name: /Ver PDF/ })).toBeVisible();
  await evidence(page, 'VEH-05');
  await card.getByRole('button', { name: 'Eliminar archivo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(card.getByText('Todavía no se ha subido la tarjeta de circulación.')).toBeVisible();
});

test('VEH-06 truck photos: upload several, gallery, primary, delete', async ({ page }) => {
  await page.goto(VEHICLE);
  const photos = page.getByRole('region', { name: 'Fotos del camión' });
  await page
    .getByTestId('vehicle-photos-input')
    .setInputFiles([await makeJpeg(page, 'frente.jpg', 215), await makeJpeg(page, 'lado.jpg', 0)]);
  await expect(photos.getByText('2 de 12 fotos')).toBeVisible();
  const strip = photos.getByRole('list', { name: /Fotos del vehículo/ });
  await strip.getByRole('button', { name: 'Mostrar lado.jpg' }).click();
  await photos.getByRole('button', { name: 'Marcar lado.jpg como principal' }).click();
  await strip.getByRole('button', { name: 'Mostrar frente.jpg' }).click();
  await expect(
    photos.getByRole('button', { name: 'Marcar frente.jpg como principal' }),
  ).toBeVisible();
  await photos.getByRole('button', { name: 'Ver frente.jpg ampliada' }).click();
  await expect(page.getByRole('dialog', { name: 'frente.jpg' }).getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await photos.getByRole('button', { name: 'Eliminar frente.jpg' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(photos.getByText('1 de 12 fotos')).toBeVisible();
  await photos.scrollIntoViewIfNeeded();
  await evidence(page, 'VEH-06');
});

test('VEH-07 plate photo: upload, view, replace, delete', async ({ page }) => {
  await page.goto(VEHICLE);
  const plate = page.getByRole('region', { name: 'Foto de la placa' });
  await page.getByTestId('plate-image-input').setInputFiles(await makePlatePng(page, 'C 100137'));
  await expect(plate.getByRole('img', { name: /Placa del vehículo/ })).toBeVisible();
  await plate.getByRole('button', { name: 'Ver ampliada' }).click();
  await expect(page.getByRole('dialog', { name: 'placa.png' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .getByTestId('plate-image-input')
    .setInputFiles(await makePlatePng(page, 'C 1', 'placa-2.png'));
  await expect(plate.getByText('placa-2.png')).toBeVisible();
  await plate.scrollIntoViewIfNeeded();
  await evidence(page, 'VEH-07');
  await plate.getByRole('button', { name: 'Eliminar foto' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(plate.getByText('Todavía no se ha subido la foto de la placa.')).toBeVisible();
});

test('VEH-08 primary photo thumbnail in the vehicle list', async ({ page }) => {
  await page.goto(VEHICLE);
  await page
    .getByTestId('vehicle-photos-input')
    .setInputFiles([await makeJpeg(page, 'a.jpg', 215)]);
  await expect(page.getByText('1 de 12 fotos')).toBeVisible();
  await page.goto(FLEET_1);
  const firstRow = page.getByRole('table').getByRole('row').nth(1);
  await expect
    .poll(() => firstRow.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(640);
  await expect(page.getByRole('table').getByRole('row').nth(2).locator('img')).toHaveCount(0);
  await evidence(page, 'VEH-08');
});

test('VEH-09 delete vehicle with a warning of what is deleted', async ({ page }) => {
  await page.goto(VEHICLE);
  await page.getByTestId('vehicle-photos-input').setInputFiles([await makeJpeg(page, 'a.jpg', 1)]);
  await expect(page.getByText('1 de 12 fotos')).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar vehículo' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('repuestos con sus adjuntos, sus mantenimientos');
  await expect(dialog).toContainText('las fotos del camión y la foto de la placa');
  await evidence(page, 'VEH-09');
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/\/flotas\/fleet-1\/vehiculos/);
  await expect.poll(() => countStoredFiles(page)).toBe(0);
});

test('REP-01 parts list: search, date range, sort and total', async ({ page }) => {
  await page.goto(`${VEHICLE}?pestana=repuestos`);
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('Total de 8 repuestos');
  await panel.getByLabel('Buscar').fill('aceite');
  await expect(page).toHaveURL(/q=aceite/);
  await panel.getByLabel('Buscar').fill('');
  await panel.getByLabel('Desde').fill('2099-01-01');
  await expect(panel).toContainText('Sin resultados');
  await panel.getByLabel('Desde').fill('');
  await panel.getByRole('button', { name: /^Cantidad/ }).click();
  await expect(page).toHaveURL(/orden=quantity/);
  await evidence(page, 'REP-01');
});

test('REP-02 and REP-03 add, edit and delete a part with an attachment', async ({ page }) => {
  await page.goto(`${VEHICLE}?pestana=repuestos`);
  await page.getByRole('button', { name: 'Agregar repuesto' }).first().click();
  const form = page.getByRole('dialog', { name: 'Agregar repuesto' });
  await form.getByLabel(/^Nombre/).fill('Filtro de prueba');
  await form.getByLabel(/Código del repuesto/).fill('FP-1');
  await form.getByLabel(/Dónde se compró/).fill('Tienda de prueba');
  await form.getByLabel(/Fecha de compra/).fill('2026-11-01');
  await form.getByLabel(/^Cantidad/).fill('2');
  await form.getByLabel(/Costo unitario/).fill('12.50');
  await form.getByLabel(/^Notas/).fill('Nota');
  await page.getByTestId('part-files-input').setInputFiles({
    name: 'factura.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await expect(form).toContainText('$25.00');
  await evidence(page, 'REP-02');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('Filtro de prueba');

  await panel.getByRole('button', { name: 'Editar Filtro de prueba' }).first().click();
  const edit = page.getByRole('dialog', { name: 'Editar repuesto' });
  await expect(edit).toContainText('factura.pdf');
  await edit.getByRole('button', { name: /Vista previa de factura\.pdf|Ver factura\.pdf/ }).click();
  await expect(page.getByRole('dialog', { name: 'factura.pdf' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Descargar/ })).toBeVisible();
  await evidence(page, 'REP-03');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await panel.getByRole('button', { name: 'Eliminar Filtro de prueba' }).first().click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(panel).not.toContainText('Filtro de prueba');
});

test('MAN-01 schedule a maintenance repeating every N months', async ({ page }) => {
  await page.goto('/vehiculos/veh-2-01?pestana=mantenimientos');
  await page.getByRole('button', { name: 'Programar mantenimiento' }).first().click();
  const form = page.getByRole('dialog', { name: 'Programar mantenimiento' });
  await form.getByLabel(/^Título/).fill('Revisión de frenos');
  await form.getByLabel(/Fecha programada/).fill('2027-03-15');
  await form.getByLabel(/^Repetir/).selectOption({ label: 'Cada 6 meses' });
  await evidence(page, 'MAN-01');
  await form
    .getByRole('button', { name: /Programar|Guardar/ })
    .last()
    .click();
  await expect(form).toBeHidden();
  const row = page.getByRole('table').getByRole('row').filter({ hasText: 'Revisión de frenos' });
  await expect(row).toContainText('15/03/2027');
  await expect(row).toContainText('Se repite cada 6 meses');
});

test('MAN-02 Próximo, Vencido, Hecho and Cancelado with their colors', async ({ page }) => {
  await page.goto('/vehiculos/veh-1-02?pestana=mantenimientos&historial=1');
  const table = page.getByRole('table');
  await expect(table.getByText('Vencido').first()).toBeVisible();
  await expect(table.getByText('Hecho').first()).toBeVisible();
  const overdue = table.getByText('Vencido').first();
  await expect(overdue).toHaveCSS('color', 'rgb(143, 11, 33)'); // danger-strong
  await expect(overdue.locator('svg')).toHaveCount(1); // icon, never color alone
  await evidence(page, 'MAN-02');
  await page.goto('/flotas/fleet-1/vehiculos');
  await expect(page.getByRole('table').getByText('Próximo').first()).toBeVisible();
});

test('MAN-03 mark as done: next occurrence and odometer update', async ({ page }) => {
  await page.goto(`${VEHICLE}?pestana=mantenimientos`);
  await page
    .getByRole('button', { name: /^Marcar como hecho/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: 'Marcar como hecho' });
  await expect(dialog).toContainText('Al guardar se programará el siguiente');
  await dialog.getByLabel(/Kilometraje al momento/).fill('999999');
  await evidence(page, 'MAN-03');
  await dialog.getByRole('button', { name: 'Marcar como hecho' }).click();
  await expect(page.getByText(/Se programó el siguiente para/)).toBeVisible();
  await page.goto(VEHICLE);
  await expect(
    page.getByRole('region', { name: 'Datos del vehículo' }).getByText(/^999.999 km$/),
  ).toBeVisible();
});

test('MAN-04 edit, cancel and delete maintenances, with history', async ({ page }) => {
  await page.goto(`${VEHICLE}?pestana=mantenimientos`);
  const table = page.getByRole('table');
  await table
    .getByRole('button', { name: /^Editar / })
    .first()
    .click();
  const edit = page.getByRole('dialog', { name: 'Editar mantenimiento' });
  await edit.getByLabel(/^Título/).fill('Servicio editado');
  await edit.getByRole('button', { name: 'Guardar' }).click();
  await expect(table).toContainText('Servicio editado');

  await table.getByRole('button', { name: 'Cancelar Servicio editado' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Cancelar mantenimiento' })
    .click();
  await page.getByRole('switch', { name: 'Ver historial' }).click();
  await expect(page).toHaveURL(/historial=1/);
  const cancelled = table.getByRole('row').filter({ hasText: 'Servicio editado' });
  await expect(cancelled).toContainText('Cancelado');
  await evidence(page, 'MAN-04');
  await cancelled.getByRole('button', { name: 'Eliminar Servicio editado' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(table).not.toContainText('Servicio editado');
});

test('MAN-05 next maintenance column and overdue filter in the vehicle list', async ({ page }) => {
  await page.goto(FLEET_1);
  await expect(page.getByRole('columnheader', { name: /Próximo mantenimiento/ })).toBeVisible();
  await page.getByRole('button', { name: /^Con mantenimiento vencido \d+$/ }).click();
  await expect(page).toHaveURL(/vencidos=1/);
  const rows = page.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(3); // header + 2 overdue
  await evidence(page, 'MAN-05');
});

test('GEN-01 light background with white cards, black text, red and blue accents, visible logo', async ({
  page,
}) => {
  await page.goto('/flotas');
  // v2: app background #F7F8FA, white cards with a #E3E6EC border.
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 248, 250)');
  const card = page.getByRole('article').first();
  await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(card).toHaveCSS('border-top-color', 'rgb(227, 230, 236)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(17, 17, 17)');
  await expect(page.locator('body')).toHaveCSS('background-image', 'none');
  await expect(page.getByRole('button', { name: 'Nueva flota', exact: true })).toHaveCSS(
    'background-color',
    'rgb(30, 58, 138)',
  );
  const logo = page.getByRole('img', { name: 'Transporte Segovia' }).first();
  await expect(logo).toBeVisible();
  const box = await logo.boundingBox();
  expect(box?.width).toBeCloseTo(148, 0);
  expect(box?.height).toBeCloseTo(148, 0); // proportions kept
  // Sidebar items are 44 px tall; the user card shows initials, name and role.
  expect((await page.getByRole('link', { name: 'Flotas' }).boundingBox())?.height).toBeCloseTo(
    44,
    0,
  );
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  // Active menu item: blue text and a red bar.
  const active = page.getByRole('link', { name: 'Flotas' });
  await expect(active).toHaveCSS('color', 'rgb(30, 58, 138)');
  expect(await active.evaluate((el) => getComputedStyle(el).boxShadow)).toContain(
    'rgb(200, 16, 46)',
  );
  // No glass effects anywhere.
  const blurred = await page.evaluate(
    () =>
      [...document.querySelectorAll('*')].filter(
        (el) => getComputedStyle(el).backdropFilter !== 'none',
      ).length,
  );
  expect(blurred).toBe(0);
  await evidence(page, 'GEN-01');
});

test('GEN-02 no horizontal scroll at 360, 768 and 1280 px', async ({ page }) => {
  const paths = [
    '/flotas',
    FLEET_1,
    VEHICLE,
    `${VEHICLE}?pestana=repuestos`,
    `${VEHICLE}?pestana=mantenimientos&historial=1`,
  ];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expectNoHorizontalScroll(page);
    }
  }
});

test('GEN-03 dates shown as dd/mm/aaaa', async ({ page }) => {
  await page.goto(FLEET_1);
  const cells = await page
    .getByRole('table')
    .getByText(/^\d{2}\/\d{2}\/\d{4}$/)
    .allTextContents();
  expect(cells.length).toBeGreaterThan(5);
  for (const date of cells) {
    const [d, m] = date.split('/').map(Number);
    expect(d).toBeLessThanOrEqual(31);
    expect(m).toBeLessThanOrEqual(12);
  }
});

test('GEN-04 sample data and reset button', async ({ page }) => {
  await page.goto('/flotas');
  await page.getByRole('button', { name: 'Eliminar Flota 2' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Nueva flota', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nueva flota' });
  await form.getByLabel('Nombre').fill('Temporal');
  await form.getByLabel('Dueño').fill('Alguien');
  await form.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'Restablecer datos de ejemplo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Restablecer' }).click();
  await expect(page.getByText('Datos de ejemplo restablecidos')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Flotas', level: 1 })).toBeVisible(); // still signed in
});

test('GEN-05 visible focus and 44 px touch targets', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(FLEET_1);
  await expect(page.getByRole('heading', { name: 'Flota 1', level: 1 })).toBeVisible();
  // Keyboard focus on the first link after the skip link (the logo).
  await page.getByRole('link', { name: 'Transporte Segovia' }).first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus-visible');
  await expect(focused).toHaveCSS('outline-style', 'solid');
  await expect(focused).toHaveCSS('outline-color', 'rgb(30, 58, 138)');
  await expect(focused).toHaveCSS('outline-width', '2px');
  await expect(focused).toHaveCSS('outline-offset', '2px');

  // Measure the settled layout: an entry animation in progress can leave sub-pixel heights.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button, a[href], select, input:not([type=file])')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return r.width > 0 && style.visibility !== 'hidden' && !el.classList.contains('sr-only');
      })
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return Math.round(r.height) < 44 && el.getAttribute('role') !== 'switch';
      })
      .map((el) => (el.textContent || el.getAttribute('aria-label') || el.tagName).trim()),
  );
  expect(small).toEqual([]);
});

test('GEN-05 text contrast of at least 4.5:1 on every main screen and dialog', async ({ page }) => {
  // Settled page (no element half-way through a fade).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const screens: Array<[string, string, () => Promise<void>]> = [
    ['1280 /flotas', '/flotas', async () => {}],
    ['1280 lista', FLEET_1, async () => {}],
    ['1280 ficha', VEHICLE, async () => {}],
    ['1280 repuestos', `${VEHICLE}?pestana=repuestos`, async () => {}],
    ['1280 mantenimientos', `${VEHICLE}?pestana=mantenimientos`, async () => {}],
    [
      '1280 Editar datos',
      VEHICLE,
      async () => {
        await page.getByRole('button', { name: 'Editar datos' }).click();
        await expect(page.getByRole('dialog', { name: 'Editar datos del vehículo' })).toBeVisible();
      },
    ],
    [
      '1280 confirmación',
      '/flotas',
      async () => {
        await page.getByRole('button', { name: /^Eliminar Flota 2/ }).click();
        await expect(page.getByRole('alertdialog')).toBeVisible();
      },
    ],
  ];
  const failures: string[] = [];
  for (const [name, url, open] of screens) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await open();
    if (name === '1280 /flotas') {
      // The probe really reads the page: against an impossible 21:1 every text fails.
      expect((await contrastProblems(page, 21)).length).toBeGreaterThan(20);
    }
    for (const p of await contrastProblems(page)) {
      failures.push(`${name}: "${p.text}" ${p.ratio}:1 (${p.color} on ${p.background})`);
    }
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/flotas');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(page.locator('dialog#mobile-nav')).toHaveAttribute('open', '');
  for (const p of await contrastProblems(page)) {
    failures.push(`360 menú: "${p.text}" ${p.ratio}:1 (${p.color} on ${p.background})`);
  }
  expect(failures).toEqual([]);
});

test('GEN-05 visible focus on link cards and in dialogs; focus goes back to the opener', async ({
  page,
}) => {
  await page.goto('/flotas');
  // Fleet card: the stretched link draws the focus ring around the whole card.
  const link = page.getByRole('link', { name: 'Flota 1' });
  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  const ring = await link.evaluate((el) => {
    const after = getComputedStyle(el, '::after');
    return { style: after.outlineStyle, color: after.outlineColor, width: after.outlineWidth };
  });
  expect(ring).toEqual({ style: 'solid', color: 'rgb(30, 58, 138)', width: '2px' });

  // Dialog opened from the keyboard: focus moves inside; Escape closes it after its exit
  // animation and the focus (still visible) returns to the button that opened it.
  const opener = page.getByRole('button', { name: 'Nueva flota', exact: true });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Nueva flota' });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(page.locator(':focus-visible')).toHaveCSS('outline-color', 'rgb(30, 58, 138)');

  // Same path for Cancel and for a backdrop click.
  await opener.click();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('GEN-06 animations play, and with reduced motion nothing moves or scales', async ({
  page,
}) => {
  // Full motion: the page entry, card lift, modal entry and 140 ms closing really run.
  await page.goto('/flotas');
  const entry = await animationsDuring(page, 300);
  expect(entry.map((a) => a.name)).toEqual(expect.arrayContaining(['enter', 'fade-in']));
  await page.waitForTimeout(800);
  const card = page.getByRole('article').first();
  await card.hover();
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el).translate)).toBe('0px -3px');
  await page.getByRole('button', { name: 'Nueva flota', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Nueva flota' })).toBeVisible();
  const opening = await visibleAnimations(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[data-closing]')).toHaveCount(1);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(opening.map((a) => a.name)).toContain('pop-in');

  // Reduced motion: no animation or transition longer than 0.01 ms anywhere, and the figures,
  // bars and dialogs show their final state at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/flotas');
  expect(await animationsDuring(page, 700)).toEqual([]);
  const summary = page.getByRole('region', { name: 'Resumen de todas las flotas' });
  await expect(summary.getByText('25', { exact: true })).toBeVisible();
  // No count-up running (it would show an aria-hidden number next to the real one).
  expect(await summary.locator('p > [aria-hidden="true"]').count()).toBe(0);
  await card.hover();
  expect(await card.evaluate((el) => getComputedStyle(el).translate)).toBe('none');
  // Pressing a button does not scale it.
  const button = page.getByRole('button', { name: 'Nueva flota', exact: true });
  const box = await button.boundingBox();
  if (!box) throw new Error('no button box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await button.evaluate((el) => getComputedStyle(el).scale)).toBe('none');
  await page.mouse.up();
  await expect(page.getByRole('dialog', { name: 'Nueva flota' })).toBeVisible();
  expect(await visibleAnimations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  // Closes at once: never marked as closing.
  await expect(page.locator('dialog[open]')).toHaveCount(0, { timeout: 100 });
  expect(await page.locator('dialog[data-closing]').count()).toBe(0);

  // List, filters, tabs and the gallery: still nothing moves.
  await page.goto(FLEET_1);
  await page.getByRole('button', { name: /^En taller \d+$/ }).click();
  expect(await animationsDuring(page, 300)).toEqual([]);
  await page.goto(VEHICLE);
  await page.getByRole('tab', { name: /Repuestos/ }).click();
  await page.getByRole('tab', { name: 'Datos' }).click();
  expect(await animationsDuring(page, 400)).toEqual([]);
  await evidence(page, 'GEN-06');
});

test('GEN-06 no layout shifts while pages load with a 4x slower CPU', async ({ page }) => {
  await trackLayoutShifts(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const results: string[] = [];
  for (const url of ['/flotas', FLEET_1, VEHICLE, `${VEHICLE}?pestana=mantenimientos`]) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    const { cls, shifts } = await layoutShift(page);
    // "Good" CLS is under 0.1; the entry animations use transform and opacity only.
    results.push(`${url}: CLS ${cls.toFixed(3)}${shifts.length ? ` (${shifts.join('; ')})` : ''}`);
    expect(cls, results.at(-1)).toBeLessThan(0.1);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(results.join('\n'));
});

test('GEN-07 fleet panel with a summary of all fleets', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/flotas');
  const summary = page.getByRole('region', { name: 'Resumen de todas las flotas' });
  const figures = summary.getByRole('listitem');
  await expect(figures).toHaveCount(4);
  await expect(figures.nth(0)).toContainText('Vehículos');
  await expect(figures.nth(0)).toContainText('25');
  await expect(figures.nth(1)).toContainText('Mantenimientos vencidos');
  await expect(figures.nth(1).getByText('2', { exact: true })).toHaveCSS(
    'color',
    'rgb(200, 16, 46)',
  );
  await expect(figures.nth(2)).toContainText('Próximos en 15 días');
  await expect(figures.nth(2).getByText('3', { exact: true })).toHaveCSS(
    'color',
    'rgb(30, 58, 138)',
  );
  await expect(figures.nth(3)).toContainText('En taller');
  await expect(figures.nth(3)).toContainText('7');

  // Each card: up-to-date bar and its numbers, alert badges.
  const first = page.getByRole('article').first();
  await expect(first.getByRole('progressbar', { name: 'Vehículos al día' })).toHaveAttribute(
    'aria-valuenow',
    '74',
  );
  await expect(first).toContainText('14 al día y 5 con aviso');
  await expect(first).toContainText('2 vencidos');
  await expect(first).toContainText('3 próximos');
  await expect(page.getByRole('article').nth(1).getByRole('progressbar')).toHaveAttribute(
    'aria-valuenow',
    '100',
  );
  await evidence(page, 'GEN-07');

  // The whole card opens the fleet; its edit button still opens the form instead.
  await first.getByRole('button', { name: /^Editar/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).toHaveURL(/\/flotas$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  // A click on an empty part of the card (the link's ::after covers it, so the text itself
  // is not the click target).
  await first.click({ position: { x: 40, y: 150 } });
  await expect(page).toHaveURL(/\/flotas\/fleet-1\/vehiculos$/);
});

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
}

async function tryLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test('ACC-01 sign in with email and password; no wildcard login', async ({ page }) => {
  await signOut(page);
  // The demo note lists the sample accounts and their password.
  const note = page.getByRole('region', { name: 'Cuentas de ejemplo para iniciar sesión' });
  await expect(note).toContainText('demo1234');
  for (const email of ['admin', 'jefatura', 'operario', 'piloto', 'inactivo']) {
    await expect(note).toContainText(`${email}@demo.segovia`);
  }
  for (const [email, password] of [
    ['admin@demo.segovia', 'otra-clave'],
    ['nadie@demo.segovia', 'demo1234'],
    ['cualquiera@ejemplo.com', 'x'],
  ]) {
    await tryLogin(page, email!, password!);
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos');
  }
  await tryLogin(page, 'operario@demo.segovia', 'demo1234');
  await expect(page.getByRole('heading', { name: 'Flotas', level: 1 })).toBeVisible();
  await expect(page.getByText('Operario', { exact: true }).first()).toBeVisible();
  await evidence(page, 'ACC-01');
});

test('ACC-02 access denied to reserved roles and inactive accounts, on the login itself', async ({
  page,
}) => {
  await signOut(page);
  await tryLogin(page, 'piloto@demo.segovia', 'demo1234');
  await expect(page.getByRole('alert')).toHaveText(
    'Tu cuenta no tiene acceso a esta plataforma. Pide a un administrador que te asigne un rol.',
  );
  await tryLogin(page, 'inactivo@demo.segovia', 'demo1234');
  await expect(page.getByRole('alert')).toHaveText(
    'Tu cuenta está desactivada. Pide a un administrador que la active.',
  );
  // No session was left behind.
  await page.goto('/flotas');
  await expect(page).toHaveURL(/\/login$/);
  await evidence(page, 'ACC-02');
});

test('ACC-03 protected routes return to the requested page; the session persists and its end is announced', async ({
  page,
  context,
}) => {
  await signOut(page);
  await page.goto(`${VEHICLE}?pestana=repuestos`);
  await expect(page).toHaveURL(/\/login$/);
  await tryLogin(page, 'jefatura@demo.segovia', 'demo1234');
  await expect(page).toHaveURL(new RegExp(`${VEHICLE}\\?pestana=repuestos$`));

  // Reloading keeps the session.
  await page.reload();
  await expect(page.getByRole('tab', { name: /Repuestos/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // Signing out in another tab ends this one too, with a notice; the cached data is dropped.
  const other = await context.newPage();
  await other.goto('/flotas');
  await signOut(other);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('status').filter({ hasText: 'Tu sesión terminó' })).toBeVisible();
  await other.close();
  await evidence(page, 'ACC-03');
});

test('ROL-01 each role sees only the actions it can do', async ({ page }) => {
  // Operario: replace files, add and edit parts and maintenances; no edit, no delete.
  await signOut(page);
  await tryLogin(page, 'operario@demo.segovia', 'demo1234');
  await page.goto('/flotas');
  await expect(page.getByRole('link', { name: 'Flota 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nueva flota', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Editar Flota/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Restablecer datos de ejemplo' })).toHaveCount(0);

  await page.goto(FLEET_1);
  await expect(page.getByRole('button', { name: 'Nuevo vehículo' })).toHaveCount(0);

  await page.goto(VEHICLE);
  await expect(page.getByRole('button', { name: /Eliminar vehículo/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar datos' })).toHaveCount(0);
  const card = page.getByRole('region', { name: 'Tarjeta de circulación' });
  await expect(card.getByRole('button', { name: /Subir archivo|Reemplazar/ })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Eliminar archivo' })).toHaveCount(0);

  await page.goto(`${VEHICLE}?pestana=repuestos`);
  await expect(page.getByRole('button', { name: 'Agregar repuesto' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Eliminar / })).toHaveCount(0);

  await page.goto(`${VEHICLE}?pestana=mantenimientos`);
  await expect(page.getByRole('button', { name: /^Marcar como hecho: / }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Eliminar / })).toHaveCount(0);

  // Typing the address of a screen without permission shows a clear message.
  await page.goto('/usuarios');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esta pantalla' }),
  ).toBeVisible();
  await evidence(page, 'ROL-01');

  // Jefatura: vehicles and deletions, but no fleets, users or sample data.
  await signOut(page);
  await tryLogin(page, 'jefatura@demo.segovia', 'demo1234');
  await page.goto(FLEET_1);
  await expect(page.getByRole('button', { name: 'Nuevo vehículo' })).toBeVisible();
  await page.goto(VEHICLE);
  await expect(page.getByRole('button', { name: /Eliminar vehículo/ })).toBeVisible();
  await page.goto('/flotas');
  await expect(page.getByRole('button', { name: 'Nueva flota', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
});

test('USR-01 the Admin manages users: roles, activation and the last-admin protection', async ({
  page,
}) => {
  await page.goto('/flotas');
  await page.getByRole('link', { name: 'Usuarios' }).click();
  await expect(page.getByRole('heading', { name: 'Usuarios', level: 1 })).toBeVisible();
  const table = page.getByRole('table');
  const rowOf = (name: string) => table.getByRole('row').filter({ hasText: name });

  await expect(rowOf('Olga Operaria')).toContainText('operario@demo.segovia');
  await rowOf('Olga Operaria').getByRole('combobox').selectOption('manager');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cambiar rol' }).click();
  await expect(page.getByText('Olga Operaria ahora es Jefatura')).toBeVisible();

  await rowOf('Iris Inactiva').getByRole('button', { name: 'Activar a Iris Inactiva' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Activar' }).click();
  await expect(rowOf('Iris Inactiva')).toContainText('Activo');

  await rowOf('Ana Admin').getByRole('button', { name: 'Desactivar a Ana Admin' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Desactivar' }).click();
  await expect(page.getByText('Debe quedar al menos un Administrador activo.')).toBeVisible();
  await evidence(page, 'USR-01');

  // The new role applies at the next sign-in.
  await signOut(page);
  await tryLogin(page, 'operario@demo.segovia', 'demo1234');
  await page.goto(VEHICLE);
  await expect(page.getByRole('button', { name: /Eliminar vehículo/ })).toBeVisible();
});
