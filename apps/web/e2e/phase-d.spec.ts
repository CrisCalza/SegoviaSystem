import { expect, test } from '@playwright/test';
import { evidence, expectNoHorizontalScroll, resetDemoData, signIn, WIDTHS } from './helpers';

/**
 * Phase D in real Chromium (demo mode): diagnoses (DIA-01, DIA-02) and work orders (OT-01,
 * OT-02). Sample data: dx-1 is open with one part short; wo-3 is in progress with stock.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

test('DIA-01 register a diagnosis from the vehicle page and add parts with their stock', async ({
  page,
}) => {
  await page.goto('/vehiculos/veh-1-01');
  await page.getByRole('link', { name: 'Registrar diagnóstico' }).click();
  await expect(page).toHaveURL(/\/diagnosticos\/nuevo\?vehiculo=veh-1-01/);
  await page.getByLabel(/^Reportado por/).selectOption({ label: 'Diego Ficticio Aguilar' });
  await page.getByLabel(/^Hallazgos/).fill('Luces traseras sin funcionar');
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByText('Abierto').first()).toBeVisible();
  await page.getByLabel('Repuesto', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Cantidad', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Agregar repuesto' }).click();
  await expect(page.getByRole('table', { name: 'Repuestos del diagnóstico' })).toBeVisible();
  await evidence(page, 'DIA-01');
});

test('DIA-02 approving with a shortage creates the work order and a draft purchase', async ({
  page,
}) => {
  await page.goto('/diagnosticos/dx-1');
  await page.getByRole('button', { name: 'Aprobar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Aprobar diagnóstico' });
  await dialog.getByLabel(/Mecánico/).selectOption({ label: 'Diego Ficticio Aguilar' });
  await dialog.getByRole('button', { name: 'Aprobar' }).click();
  await expect(page.getByRole('link', { name: /Orden de trabajo OT-0000/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Compra OC-0000\d+ \(borrador\)/ })).toBeVisible();
  await page.getByRole('link', { name: /Compra OC-0000/ }).click();
  await expect(page.getByText('Comprador asignado automáticamente')).toBeVisible();
  await evidence(page, 'DIA-02');
});

test('OT-01 start and close a work order: the stock goes down and the history shows it', async ({
  page,
}) => {
  await page.goto('/ordenes-de-trabajo/wo-2');
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(page.getByText('En curso').first()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar orden' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cerrar orden de trabajo' });
  await dialog.getByLabel(/Notas de cierre/).fill('Empaque cambiado');
  await dialog.getByRole('button', { name: 'Cerrar orden' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar orden' })).toHaveCount(0);
  await page.goto('/vehiculos/veh-1-16?pestana=repuestos');
  await expect(
    page.getByRole('table', { name: 'Repuestos usados en órdenes cerradas' }),
  ).toBeVisible();
  await evidence(page, 'OT-01');
});

test('OT-02 a mileage below the odometer is refused and nothing closes', async ({ page }) => {
  await page.goto('/ordenes-de-trabajo/wo-3');
  await page.getByRole('button', { name: 'Cerrar orden' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cerrar orden de trabajo' });
  await dialog.getByLabel(/Kilometraje al cerrar/).fill('1');
  await dialog.getByRole('button', { name: 'Cerrar orden' }).click();
  await expect(dialog.getByRole('alert')).toContainText('no puede ser negativo ni menor');
  await evidence(page, 'OT-02');
});

test('Phase D screens have no horizontal scroll at 360, 768 and 1280 px', async ({ page }) => {
  for (const path of [
    '/diagnosticos',
    '/diagnosticos/dx-1',
    '/ordenes-de-trabajo',
    '/ordenes-de-trabajo/wo-1',
    '/vehiculos/veh-2-02?pestana=repuestos',
  ]) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  }
});
