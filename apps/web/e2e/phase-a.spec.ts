import { expect, test, type Page } from '@playwright/test';
import { evidence, expectNoHorizontalScroll, resetDemoData, signIn, WIDTHS } from './helpers';
import { contrastProblems } from './motion';

/**
 * Phase A in real Chromium (demo mode): EMP-01, CAT-01 and the acceptance criteria of process 6
 * (PIL-01 to PIL-03). Evidence screenshots go to docs/screenshots/feature-<ID>.png.
 * The sample data: veh-1-01 (F1-001) is driven by Gabriel Muestra Rosales, with a closed
 * assignment of Luis Muestra Orellana (inactive) before; F1-019 has no driver.
 */

const VEHICLE = '/vehiculos/veh-1-01';

/** Today in El Salvador (the browser runs in another time zone on purpose). */
function svToday(offsetDays = 0) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/El_Salvador' }).format(
    new Date(),
  );
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('/');

async function switchUser(page: Page, email: string) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await signIn(page, email);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

test('EMP-01 employees with role and supervisor, without cycles', async ({ page }) => {
  await page.goto('/flotas');
  await page.getByRole('link', { name: 'Empleados' }).first().click();
  await expect(page.getByRole('heading', { name: 'Empleados', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'Empleados' });
  await expect(table.getByRole('row')).toHaveCount(13);

  // Create one, reporting to Diego (a mechanic who leads two others).
  await page.getByRole('link', { name: 'Nuevo empleado' }).click();
  await page.getByLabel(/Nombre completo/).fill('Prueba E2E Mecánico');
  await page.getByLabel(/^Rol/).selectOption({ label: 'Mecánico' });
  await page.getByLabel('Jefe inmediato').selectOption({ label: 'Diego Ficticio Aguilar' });
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('heading', { name: 'Prueba E2E Mecánico', level: 1 })).toBeVisible();

  // Diego cannot report to anyone in his own team.
  await page.goto('/empleados');
  await table.getByRole('link', { name: 'Diego Ficticio Aguilar' }).click();
  await expect(
    page.getByRole('heading', { name: 'Diego Ficticio Aguilar', level: 1 }),
  ).toBeVisible();
  await expect(page.getByLabel('Jefe inmediato').locator('option')).not.toHaveCount(0);
  const options = await page.getByLabel('Jefe inmediato').locator('option').allTextContents();
  expect(options).toContain('Andrea Ejemplo Rivas');
  for (const name of ['Diego Ficticio Aguilar', 'Elena Prueba Mejía', 'Prueba E2E Mecánico']) {
    expect(options).not.toContain(name);
  }
  await evidence(page, 'EMP-01');

  // Operario reads, without actions.
  await switchUser(page, 'operario@demo.segovia');
  await page.goto('/empleados');
  await expect(page.getByRole('table', { name: 'Empleados' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nuevo empleado' })).toHaveCount(0);
  await page.goto('/empleados/nuevo');
  await expect(
    page.getByRole('heading', { name: 'No tienes permiso para ver esta pantalla' }),
  ).toBeVisible();
});

test('CAT-01 catalogs: models, categories, units and maintenance types', async ({ page }) => {
  await page.goto('/catalogos');
  await expect(page.getByRole('tab')).toHaveText([
    'Modelos de vehículo',
    'Categorías',
    'Unidades',
    'Tipos de mantenimiento',
  ]);
  const models = page.getByRole('table', { name: 'Modelos de vehículo' });
  await expect(models.getByRole('row')).toHaveCount(7);

  await page.getByRole('button', { name: 'Agregar modelo' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Agregar modelo' });
  await dialog.getByLabel(/Marca/).fill('isuzu');
  await dialog.getByLabel(/Modelo/).fill('npr');
  await dialog.getByRole('button', { name: 'Crear' }).click();
  await expect(dialog.getByText('Ya existe un registro con ese nombre.')).toBeVisible();
  await dialog.getByLabel(/Modelo/).fill('ELF 600');
  await dialog.getByRole('button', { name: 'Crear' }).click();
  await expect(dialog).toBeHidden();
  await expect(models.getByRole('row')).toHaveCount(8);

  // A model in use cannot be deleted.
  await models.getByRole('button', { name: 'Eliminar Hino Serie 300' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Está en uso y no se puede eliminar.')).toBeVisible();

  await page.getByRole('tab', { name: 'Tipos de mantenimiento' }).click();
  await expect(page).toHaveURL(/pestana=tipos-de-mantenimiento/);
  const types = page.getByRole('table', { name: 'Tipos de mantenimiento' });
  await types.getByRole('button', { name: 'Desactivar Aceite de caja' }).click();
  await expect(types.getByRole('row').filter({ hasText: 'Aceite de caja' })).toContainText(
    'Inactivo',
  );
  await evidence(page, 'CAT-01');

  // The new model is offered in the vehicle form.
  await page.goto('/flotas/fleet-1/vehiculos');
  await page.getByRole('button', { name: 'Nuevo vehículo' }).first().click();
  await expect(
    page
      .getByRole('dialog')
      .getByLabel(/Marca y modelo/)
      .locator('option', { hasText: 'Isuzu ELF 600' }),
  ).toHaveCount(1);
});

test('PIL-01 assigning a driver closes the previous assignment; the history shows every date', async ({
  page,
}) => {
  await page.goto(`${VEHICLE}?pestana=pilotos`);
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByText('Piloto actual')).toBeVisible();
  const history = panel.getByRole('table', { name: 'Asignaciones de pilotos del vehículo' });
  await expect(history.getByRole('row')).toHaveCount(3); // header + 2

  await panel.getByRole('button', { name: 'Asignar piloto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Asignar piloto' });
  const driver = dialog.getByLabel(/Piloto/);
  // Neither the current driver nor the inactive one nor a mechanic is offered.
  const offered = await driver.locator('option').allTextContents();
  expect(offered).not.toContain('Gabriel Muestra Rosales');
  expect(offered).not.toContain('Luis Muestra Orellana');
  expect(offered).not.toContain('Diego Ficticio Aguilar');
  await driver.selectOption({ label: 'Héctor Demo Alvarado' });
  // A future date is refused.
  await dialog.getByLabel(/Desde/).fill(svToday(1));
  await dialog.getByRole('button', { name: 'Asignar piloto' }).click();
  await expect(dialog.getByText('La fecha no puede ser posterior a hoy')).toBeVisible();
  await dialog.getByLabel(/Desde/).fill(svToday());
  await dialog.getByRole('button', { name: 'Asignar piloto' }).click();
  await expect(page.getByText('Héctor Demo Alvarado asignado')).toBeVisible();

  await expect(history.getByRole('row')).toHaveCount(4);
  const rows = history.getByRole('row');
  await expect(rows.nth(1)).toContainText('Héctor Demo Alvarado');
  await expect(rows.nth(1)).toContainText('Vigente');
  await expect(rows.nth(2)).toContainText('Gabriel Muestra Rosales');
  await expect(rows.nth(2)).toContainText(ddmmyyyy(svToday(-1)));
  await expect(rows.nth(2)).toContainText('Terminada');
  await evidence(page, 'PIL-01');
});

test('PIL-02 a driver can have two current vehicles; ending an assignment', async ({ page }) => {
  // Gabriel already drives F1-001; give him F1-019 too.
  await page.goto('/flotas/fleet-1/vehiculos?q=F1-019');
  await page.getByRole('table').getByRole('link', { name: 'F1-019' }).click();
  await page.getByRole('tab', { name: 'Pilotos' }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByText('Este vehículo no tiene piloto asignado.')).toBeVisible();
  await panel.getByRole('button', { name: 'Asignar piloto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Asignar piloto' });
  await dialog.getByLabel(/Piloto/).selectOption({ label: 'Gabriel Muestra Rosales' });
  await dialog.getByRole('button', { name: 'Asignar piloto' }).click();
  await expect(page.getByText('Gabriel Muestra Rosales asignado')).toBeVisible();

  await panel.getByRole('link', { name: 'Gabriel Muestra Rosales' }).first().click();
  const vehicles = page.getByRole('heading', { name: 'Vehículos asignados' }).locator('..');
  await expect(vehicles.getByRole('link', { name: /^F1-001/ })).toBeVisible();
  await expect(vehicles.getByRole('link', { name: /^F1-019/ })).toBeVisible();
  await evidence(page, 'PIL-02');

  // Terminar asignación.
  await vehicles.getByRole('link', { name: /^F1-019/ }).click();
  await page.getByRole('tab', { name: 'Pilotos' }).click();
  await page.getByRole('tabpanel').getByRole('button', { name: 'Terminar asignación' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Terminar asignación' }).click();
  await expect(page.getByText('Asignación terminada')).toBeVisible();
  await expect(
    page.getByRole('tabpanel').getByText('Este vehículo no tiene piloto asignado.'),
  ).toBeVisible();

  // Operario sees the drivers but has no buttons.
  await switchUser(page, 'operario@demo.segovia');
  await page.goto(`${VEHICLE}?pestana=pilotos`);
  await expect(page.getByRole('tabpanel').getByText('Piloto actual')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Asignar piloto' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Terminar asignación' })).toHaveCount(0);
});

test('PIL-03 move several vehicles to another fleet at once', async ({ page }) => {
  await page.goto('/flotas/fleet-1/vehiculos');
  const table = page.getByRole('table');
  await table.getByRole('checkbox', { name: 'Seleccionar F1-001' }).check();
  await table.getByRole('checkbox', { name: 'Seleccionar F1-002' }).check();
  await expect(page.getByText('2 seleccionados')).toBeVisible();
  await page.getByRole('button', { name: 'Trasladar a otra flota' }).click();
  const dialog = page.getByRole('dialog', { name: 'Trasladar vehículos' });
  await expect(dialog.getByLabel(/Flota de destino/)).toHaveValue('fleet-2');
  await dialog.getByRole('button', { name: 'Trasladar' }).click();
  await expect(page.getByText('2 vehículos trasladados a Flota 2')).toBeVisible();
  await expect(page.getByText('1–10 de 17')).toBeVisible();
  await evidence(page, 'PIL-03');

  await page.goto('/flotas/fleet-2/vehiculos');
  await expect(page.getByRole('table').getByRole('link', { name: 'F1-001' })).toBeVisible();
});

test('Phase A screens have no horizontal scroll at 360, 768 and 1280 px', async ({ page }) => {
  for (const path of [
    '/empleados',
    '/empleados/emp-07',
    '/catalogos',
    `${VEHICLE}?pestana=pilotos`,
  ]) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  }
});

test('Phase A screens keep text contrast of at least 4.5:1', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  for (const path of [
    '/empleados',
    '/empleados/emp-07',
    '/catalogos',
    '/catalogos?pestana=tipos-de-mantenimiento',
    `${VEHICLE}?pestana=pilotos`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    for (const p of await contrastProblems(page)) {
      failures.push(`${path}: "${p.text}" ${p.ratio}:1 (${p.color} on ${p.background})`);
    }
  }
  expect(failures).toEqual([]);
});
