import { expect, test } from '@playwright/test';
import { evidence, expectNoHorizontalScroll, resetDemoData, signIn, WIDTHS } from './helpers';

/**
 * Phase E in real Chromium (demo mode): maintenance types with suggested parts (MAN-06, MAN-07),
 * vehicle retention (VEH-10), audit log (AUD-01) and the dashboard figures (DASH-01). Sample
 * data: "Cambio de aceite" suggests two parts; veh-2-02 has a closed work order.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

test('MAN-06 a maintenance type proposes title and repetition; its order copies the parts', async ({
  page,
}) => {
  await page.goto('/vehiculos/veh-1-01?pestana=mantenimientos');
  await page.getByRole('button', { name: 'Programar mantenimiento' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tipo de mantenimiento').selectOption({ label: 'Aceite de caja' });
  await expect(dialog.getByLabel(/^Título/)).toHaveValue('Aceite de caja');
  await expect(dialog.getByLabel('Repetir')).toHaveValue('12');
  await dialog.getByLabel(/^Fecha programada/).fill('2027-03-01');
  await dialog.getByRole('button', { name: 'Programar mantenimiento' }).click();
  await page
    .getByRole('button', { name: 'Crear orden de trabajo de Aceite de caja' })
    .first()
    .click();
  const create = page.getByRole('dialog', { name: 'Crear orden de trabajo' });
  await create.getByLabel(/Mecánico/).selectOption({ label: 'Diego Ficticio Aguilar' });
  await create.getByRole('button', { name: 'Crear orden' }).click();
  await create.getByRole('link', { name: 'Ver la orden de trabajo' }).click();
  await expect(page.getByRole('table', { name: 'Repuestos de la orden' })).toContainText(
    'ACE-CAJ-80W90',
  );
  await evidence(page, 'MAN-06');
});

test('MAN-07 suggested parts are managed in Catálogos', async ({ page }) => {
  await page.goto('/catalogos?pestana=tipos-de-mantenimiento');
  await page.getByRole('button', { name: 'Repuestos sugeridos de Filtro de aire' }).first().click();
  const dialog = page.getByRole('dialog', { name: /Repuestos sugeridos: Filtro de aire/ });
  await expect(dialog.getByText(/FIL-AIR-001/)).toBeVisible();
  await dialog.getByLabel('Repuesto').selectOption({ index: 1 });
  await dialog.getByLabel('Cantidad').fill('2');
  await dialog.getByRole('button', { name: 'Agregar' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await evidence(page, 'MAN-07');
});

test('VEH-10 a vehicle with history is not deleted and can be marked out of service', async ({
  page,
}) => {
  await page.goto('/vehiculos/veh-2-02');
  await page.getByRole('button', { name: 'Eliminar vehículo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  const keep = page.getByRole('alertdialog', { name: /tiene historial/ });
  await expect(keep).toBeVisible();
  await keep.getByRole('button', { name: 'Marcar como fuera de servicio' }).click();
  await expect(page.getByText('Fuera de servicio').first()).toBeVisible();
  await evidence(page, 'VEH-10');
});

test('AUD-01 the Admin reads the audit log; the Operario does not see it', async ({ page }) => {
  await page.goto('/vehiculos/veh-2-02');
  await page.getByRole('button', { name: 'Eliminar vehículo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await page
    .getByRole('alertdialog', { name: /tiene historial/ })
    .getByRole('button', { name: 'Marcar como fuera de servicio' })
    .click();
  await page.goto('/auditoria?tabla=vehicles');
  await expect(page.getByRole('table', { name: 'Auditoría' })).toContainText('Cambio');
  await evidence(page, 'AUD-01');
  await page.goto('/flotas');
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  await signIn(page, 'operario@demo.segovia');
  await expect(page.getByRole('link', { name: 'Auditoría' })).toHaveCount(0);
  await page.goto('/auditoria');
  await expect(page.getByText('No tienes permiso para ver esta pantalla')).toBeVisible();
});

test('DASH-01 the fleet panel shows parts below the minimum and open work orders', async ({
  page,
}) => {
  await page.goto('/flotas');
  await expect(page.getByText('Repuestos bajo el mínimo', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Ver órdenes abiertas' }).click();
  await expect(page).toHaveURL(/estado=activas/);
  await expect(page.getByRole('table', { name: 'Órdenes de trabajo' })).toBeVisible();
  await evidence(page, 'DASH-01');
});

test('Phase E screens have no horizontal scroll at 360, 768 and 1280 px', async ({ page }) => {
  for (const path of ['/auditoria', '/flotas', '/catalogos?pestana=tipos-de-mantenimiento']) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  }
});
