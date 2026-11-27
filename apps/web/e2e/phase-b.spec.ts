import { expect, test } from '@playwright/test';
import { evidence, expectNoHorizontalScroll, resetDemoData, signIn, WIDTHS } from './helpers';
import { contrastProblems } from './motion';

/**
 * Phase B in real Chromium (demo mode): the parts catalog (REP-04 to REP-06) and suppliers with
 * process 8 (PRV-01, PRV-02). Evidence screenshots go to docs/screenshots/feature-<ID>.png.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

test('REP-04 parts catalog: search, category filter, create with a unique code', async ({
  page,
}) => {
  await page.goto('/flotas');
  await page.getByRole('link', { name: 'Repuestos' }).first().click();
  await expect(page.getByRole('heading', { name: 'Repuestos', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'Catálogo de repuestos' });
  await page.getByLabel('Buscar').fill('llanta');
  await expect(page).toHaveURL(/q=llanta/);
  // Three tires and the tire valve, plus the header row.
  await expect(table.getByRole('row')).toHaveCount(5);
  await evidence(page, 'REP-04');

  await page.goto('/repuestos/nuevo');
  await page.getByLabel(/Código interno/).fill('fil-ace-001');
  await page.getByLabel(/^Nombre/).fill('Filtro de prueba');
  await page.getByLabel(/Categoría/).selectOption({ label: 'Filtros' });
  await page.getByLabel(/Unidad/).selectOption({ label: 'Unidad (unidad)' });
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByText('Ya existe un repuesto con el código FIL-ACE-001')).toBeVisible();
  await page.getByLabel(/Código interno/).fill('e2e  prueba 1');
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('heading', { name: 'Filtro de prueba', level: 1 })).toBeVisible();
  await expect(page.getByText('E2E PRUEBA 1').first()).toBeVisible();
});

test('REP-05 part page: files, compatible models and the suppliers that sell it', async ({
  page,
}) => {
  await page.goto('/repuestos/part-001');
  await expect(
    page.getByRole('heading', { name: 'Filtro de aceite Isuzu', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Repuestos Ejemplo, S.A. de C.V.' })).toBeVisible();
  await page.getByLabel('Tipo de archivo').selectOption('datasheet');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Agregar archivo' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'ficha.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await expect(page.getByRole('button', { name: 'Ver ficha.pdf' })).toBeVisible();
  await page.getByLabel('Modelo de vehículo').selectOption({ label: 'Toyota Hilux' });
  await page.getByLabel('Desde el año').fill('2018');
  await page.getByRole('button', { name: 'Guardar modelo' }).click();
  await expect(page.getByText('Toyota Hilux').first()).toBeVisible();
  await expect(page.getByText('Desde 2018')).toBeVisible();
  await evidence(page, 'REP-05');
});

test('REP-06 the Operario edits parts but deletes nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  await signIn(page, 'operario@demo.segovia');
  await page.goto('/repuestos/part-002');
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
  await page.goto('/proveedores/sup-1?pestana=vendedores');
  await expect(page.getByRole('table', { name: 'Vendedores del proveedor' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Trasladar a / })).toHaveCount(0);
});

test('PRV-01 suppliers with branches and their price list', async ({ page }) => {
  await page.goto('/proveedores');
  const table = page.getByRole('table', { name: 'Proveedores' });
  await expect(table.getByRole('row')).toHaveCount(4);
  await table.getByRole('link', { name: 'Distribuidora Demo Diésel' }).click();
  await page.getByRole('tab', { name: 'Sucursales' }).click();
  await expect(page).toHaveURL(/pestana=sucursales/);
  await page.getByRole('button', { name: 'Agregar sucursal' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva sucursal' });
  await dialog.getByLabel(/^Nombre/).fill('Sucursal E2E');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('table', { name: 'Sucursales del proveedor' })).toContainText(
    'Sucursal E2E',
  );
  await page.getByRole('tab', { name: 'Repuestos que vende' }).click();
  await expect(page.getByRole('table', { name: 'Repuestos que vende' })).toBeVisible();
  await evidence(page, 'PRV-01');
});

test('PRV-02 move a salesperson: the previous branch closes the day before, history kept', async ({
  page,
}) => {
  await page.goto('/proveedores/sup-1?pestana=vendedores');
  await page.getByRole('button', { name: 'Trasladar a Bruno Ejemplo Castro' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Trasladar a Bruno Ejemplo Castro' });
  await dialog.getByLabel(/Sucursal nueva/).selectOption({ label: 'Casa matriz' });
  await dialog.getByRole('button', { name: 'Trasladar' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Historial de Bruno Ejemplo Castro' }).first().click();
  const history = page.getByRole('dialog', { name: 'Historial de Bruno Ejemplo Castro' });
  await expect(history.getByRole('listitem')).toHaveCount(2);
  await expect(history.getByRole('listitem').first()).toContainText('Casa matriz');
  await expect(history.getByRole('listitem').first()).toContainText('Actual');
  await evidence(page, 'PRV-02');
});

test('Phase B screens have no horizontal scroll at 360, 768 and 1280 px', async ({ page }) => {
  for (const path of [
    '/repuestos',
    '/repuestos/part-001',
    '/proveedores',
    '/proveedores/sup-1?pestana=vendedores',
    '/proveedores/sup-1?pestana=repuestos',
  ]) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  }
});

test('Phase B screens keep text contrast of at least 4.5:1', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  for (const path of ['/repuestos', '/repuestos/part-001', '/proveedores', '/proveedores/sup-1']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    for (const p of await contrastProblems(page)) {
      failures.push(`${path}: "${p.text}" ${p.ratio}:1 (${p.color} on ${p.background})`);
    }
  }
  expect(failures).toEqual([]);
});
