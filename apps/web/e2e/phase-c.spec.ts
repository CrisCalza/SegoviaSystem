import { expect, test } from '@playwright/test';
import { evidence, expectNoHorizontalScroll, resetDemoData, signIn, WIDTHS } from './helpers';

/**
 * Phase C in real Chromium (demo mode): purchases (COM-01, COM-02) and inventory (INV-01,
 * INV-02). Sample data: part-003 (FIL-ACE-003) has no stock and a minimum of 2.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

test('COM-01 create, fill and send a purchase order; the total comes from the items', async ({
  page,
}) => {
  await page.goto('/compras/nueva');
  await page.getByLabel(/^Proveedor/).selectOption({ label: 'Repuestos Ejemplo, S.A. de C.V.' });
  await page.getByLabel(/^Comprador/).selectOption({ label: 'Bruno Muestra Castillo' });
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('heading', { name: /^OC-0000\d\d$/, level: 1 })).toBeVisible();
  await page
    .getByLabel('Repuesto', { exact: true })
    .selectOption({ label: 'FIL-ACE-003 · Filtro de aceite Freightliner' });
  await page.getByLabel('Cantidad', { exact: true }).fill('4');
  await page.getByLabel('Precio unitario (USD)').fill('10');
  await page.getByRole('button', { name: 'Agregar renglón' }).click();
  await expect(page.getByText('Total: $40.00')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Enviar la orden' })
    .getByRole('button', { name: 'Enviar' })
    .click();
  await expect(page.getByText('Enviada').first()).toBeVisible();
  await evidence(page, 'COM-01');
});

test('COM-02 receiving a sent order raises the stock; a repeated invoice is refused', async ({
  page,
}) => {
  await page.goto('/compras?estado=sent');
  await page.getByRole('table', { name: 'Órdenes de compra' }).getByRole('link').first().click();
  await page.getByRole('button', { name: 'Recibir', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Recibir la orden' });
  await dialog.getByLabel(/Número de factura/).fill('F-1001');
  await dialog.getByRole('button', { name: 'Recibir' }).click();
  await expect(dialog.getByRole('alert')).toContainText('ya se registró');
  await dialog.getByLabel(/Número de factura/).fill('F-NUEVA');
  await dialog.getByRole('button', { name: 'Recibir' }).click();
  await expect(page.getByText('Recibida').first()).toBeVisible();
  await page.goto('/inventario/part-003');
  // Initial count of 6 (sample data) plus the 2 received.
  await expect(page.getByText('Existencia actual: 8')).toBeVisible();
  await evidence(page, 'COM-02');
});

test('INV-01 inventory: below the minimum, and a purchase started from there', async ({ page }) => {
  await page.goto('/inventario');
  await page.getByRole('switch', { name: 'Solo bajo el mínimo' }).click();
  await expect(page).toHaveURL(/bajo=1/);
  await page
    .getByRole('link', { name: /Crear orden de compra de Filtro de aceite Toyota/ })
    .first()
    .click();
  // Stock 3, minimum 4: the suggested quantity is 1.
  await expect(page).toHaveURL(/repuesto=part-004&cantidad=1/);
  await evidence(page, 'INV-01');
});

test('INV-02 adjustments need a reason and never leave the stock negative', async ({ page }) => {
  await page.goto('/inventario/part-001');
  await page.getByRole('button', { name: 'Ajustar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajustar existencia' });
  await dialog.getByLabel(/Cantidad/).fill('-500');
  await dialog.getByLabel(/Motivo/).fill('Conteo físico');
  await dialog.getByRole('button', { name: 'Ajustar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('negativa');
  await dialog.getByLabel(/Cantidad/).fill('-1');
  await dialog.getByRole('button', { name: 'Ajustar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Conteo físico').first()).toBeVisible();
  await evidence(page, 'INV-02');
});

test('Phase C screens have no horizontal scroll at 360, 768 and 1280 px', async ({ page }) => {
  for (const path of ['/compras', '/compras/po-1', '/inventario', '/inventario/part-001']) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  }
});
