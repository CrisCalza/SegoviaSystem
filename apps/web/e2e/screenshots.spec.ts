import { expect, test, type Page } from '@playwright/test';
import {
  expectNoHorizontalScroll,
  makeJpeg,
  makePlatePng,
  resetDemoData,
  SCREENSHOTS,
  signIn,
  WIDTHS,
} from './helpers';

/**
 * Screenshots of every main screen at 360, 768 and 1280 px into docs/screenshots/,
 * checking on each one that the page never scrolls horizontally.
 */

const VEHICLE = '/vehiculos/veh-1-01';

async function shot(page: Page, width: number, name: string, fullPage = true) {
  await expectNoHorizontalScroll(page);
  // Let fonts and object URLs settle.
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SCREENSHOTS}/${width}-${name}.png`, fullPage });
}

/** Adds two truck photos and a plate photo to the vehicle shown in the detail screenshots. */
async function addVehicleFiles(page: Page) {
  await page.goto(VEHICLE);
  await page
    .getByTestId('vehicle-photos-input')
    .setInputFiles([
      await makeJpeg(page, 'frente.jpg', 215),
      await makeJpeg(page, 'lado.jpg', 0),
      await makeJpeg(page, 'atras.jpg', 120),
    ]);
  await expect(page.getByText('3 de 12 fotos')).toBeVisible();
  await page.getByTestId('plate-image-input').setInputFiles(await makePlatePng(page, 'C 100137'));
  await expect(page.getByRole('img', { name: /Placa del vehículo/ })).toBeVisible();
}

for (const width of WIDTHS) {
  test.describe(`${width} px`, () => {
    // Reduced motion: captures show the settled page, never a frame in the middle of an animation.
    test.use({ viewport: { width, height: width < 640 ? 800 : 900 }, reducedMotion: 'reduce' });

    test('login and home', async ({ page }) => {
      await page.goto('/login');
      await resetDemoData(page);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
      await shot(page, width, 'login', false);
      await page.goto('/');
      await shot(page, width, 'home', false);
    });

    test('app screens', async ({ page }) => {
      await page.goto('/login');
      await resetDemoData(page);
      await signIn(page);
      await addVehicleFiles(page);

      // Fleets
      await page.goto('/flotas');
      await expect(page.getByRole('heading', { name: 'Flotas', level: 1 })).toBeVisible();
      await expect(page.getByText(/vencidos?$/).first()).toBeVisible();
      await shot(page, width, 'fleets');
      await page.getByRole('button', { name: 'Nueva flota', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await shot(page, width, 'fleet-form', false);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /Eliminar Flota 2/ }).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await shot(page, width, 'fleet-delete-blocked', false);
      await page.keyboard.press('Escape');

      // Vehicle list (thumbnail on F1-001)
      await page.goto('/flotas/fleet-1/vehiculos');
      await expect(page.getByRole('heading', { name: 'Flota 1', level: 1 })).toBeVisible();
      await expect(page.locator('main img:visible').first()).toBeVisible();
      await shot(page, width, 'vehicles');
      await page.goto('/flotas/fleet-1/vehiculos?vencidos=1');
      await expect(
        page.getByRole('button', { name: /^Con mantenimiento vencido/ }),
      ).toHaveAttribute('aria-pressed', 'true');
      await shot(page, width, 'vehicles-overdue');
      await page.goto('/flotas/fleet-1/vehiculos');
      await page.getByRole('button', { name: 'Nuevo vehículo' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await shot(page, width, 'vehicle-new', false);
      await page.keyboard.press('Escape');

      // Vehicle detail: Datos tab with card, plate and photos
      await page.goto(VEHICLE);
      await expect(page.getByText('3 de 12 fotos')).toBeVisible();
      await expect(page.getByRole('img', { name: /Placa del vehículo/ })).toBeVisible();
      await shot(page, width, 'vehicle-detail');
      await page.getByRole('button', { name: 'Editar datos' }).click();
      await expect(page.getByRole('dialog', { name: 'Editar datos del vehículo' })).toBeVisible();
      await shot(page, width, 'vehicle-edit', false);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^Ver frente\.jpg ampliada$/ }).click();
      await expect(page.getByRole('dialog', { name: 'frente.jpg' }).getByRole('img')).toBeVisible();
      await shot(page, width, 'vehicle-photo-preview', false);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Eliminar vehículo' }).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await shot(page, width, 'vehicle-delete', false);
      await page.keyboard.press('Escape');

      // Parts
      await page.goto(`${VEHICLE}?pestana=repuestos`);
      await expect(page.getByRole('tabpanel')).toContainText('Total');
      await shot(page, width, 'parts');
      await page.getByRole('button', { name: 'Agregar repuesto' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await shot(page, width, 'part-form', false);
      await page.keyboard.press('Escape');

      // Maintenances
      await page.goto(`${VEHICLE}?pestana=mantenimientos`);
      await expect(page.getByRole('tabpanel')).toContainText('Fecha programada');
      await shot(page, width, 'maintenances');
      await page.goto(`${VEHICLE}?pestana=mantenimientos&historial=1`);
      await expect(page.getByRole('tabpanel')).toContainText('Hecho');
      await shot(page, width, 'maintenances-history');
      await page.getByRole('button', { name: 'Programar mantenimiento' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await shot(page, width, 'maintenance-schedule', false);
      await page.keyboard.press('Escape');

      if (width < 1024) {
        await page.getByRole('button', { name: 'Abrir menú' }).click();
        await expect(page.getByRole('dialog', { name: 'Menú principal' })).toBeVisible();
        await shot(page, width, 'menu-open', false);
        await page.keyboard.press('Escape');
      }
    });

    test('design system', async ({ page }) => {
      // /diseno exists only in development builds; skip when serving the production build.
      const response = await page.goto('/diseno');
      const isGuide = await page
        .getByRole('heading', { name: 'Sistema de diseño' })
        .waitFor({ timeout: 10_000 })
        .then(() => true)
        .catch(() => false);
      test.skip(!response || !isGuide, '/diseno is only available with the dev server');
      await shot(page, width, 'design');
    });
  });
}
