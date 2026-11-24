import { expect, test } from '@playwright/test';
import { countStoredFiles, makeJpeg, makePlatePng, resetDemoData, signIn } from './helpers';

const VEHICLE = '/vehiculos/veh-1-03';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await resetDemoData(page);
  await signIn(page);
});

test('truck photos, plate photo and list thumbnail in Chromium', async ({ page }) => {
  await page.goto(VEHICLE);
  const photos = page.getByRole('region', { name: 'Fotos del camión' });
  await expect(photos.getByText('Todavía no hay fotos del camión.')).toBeVisible();

  // Several files at once through the real <input multiple> (FileList is live in real browsers).
  await page
    .getByTestId('vehicle-photos-input')
    .setInputFiles([
      await makeJpeg(page, 'frente.jpg', 210),
      await makeJpeg(page, 'lado.jpg', 20),
      { name: 'factura.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    ]);
  await expect(photos.getByRole('alert')).toContainText('factura.pdf');
  await expect(photos.getByText('2 de 12 fotos')).toBeVisible();
  const gallery = photos.getByRole('list', { name: /Fotos del vehículo/ });
  await expect(gallery.getByRole('button', { name: /^Mostrar / })).toHaveCount(2);
  // The big photo really decodes (object URL from IndexedDB) and is the primary one.
  const big = photos.getByRole('img', { name: /^Foto 1 del vehículo / });
  await expect.poll(() => big.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640);
  await expect(gallery.getByText('Principal')).toHaveCount(1);

  await gallery.getByRole('button', { name: 'Mostrar lado.jpg' }).click();
  await photos.getByRole('button', { name: 'Marcar lado.jpg como principal' }).click();
  await gallery.getByRole('button', { name: 'Mostrar frente.jpg' }).click();
  await expect(
    photos.getByRole('button', { name: 'Marcar frente.jpg como principal' }),
  ).toBeVisible();

  await gallery.getByRole('button', { name: 'Mostrar lado.jpg' }).click();
  await photos.getByRole('button', { name: 'Ver lado.jpg ampliada' }).click();
  const preview = page.getByRole('dialog', { name: 'lado.jpg' });
  await expect(preview.getByRole('img')).toBeVisible();
  await preview.getByRole('button', { name: 'Cerrar' }).click();

  await gallery.getByRole('button', { name: 'Mostrar frente.jpg' }).click();
  await photos.getByRole('button', { name: 'Eliminar frente.jpg' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(photos.getByText('1 de 12 fotos')).toBeVisible();

  // Plate photo: upload, enlarged view, replace.
  const plate = page.getByRole('region', { name: 'Foto de la placa' });
  await page.getByTestId('plate-image-input').setInputFiles(await makePlatePng(page, 'P 147'));
  await expect(plate.getByRole('img', { name: /Placa del vehículo/ })).toBeVisible();
  await plate.getByRole('button', { name: 'Ver ampliada' }).click();
  await expect(page.getByRole('dialog', { name: 'placa.png' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .getByTestId('plate-image-input')
    .setInputFiles(await makePlatePng(page, 'P 999', 'placa-nueva.png'));
  await expect(plate.getByText('placa-nueva.png')).toBeVisible();
  expect(await countStoredFiles(page)).toBe(2); // 1 photo + 1 plate (old plate file deleted)

  // Survives a reload (IndexedDB + localStorage).
  await page.reload();
  await expect(photos.getByText('1 de 12 fotos')).toBeVisible();
  await expect(plate.getByText('placa-nueva.png')).toBeVisible();

  // Thumbnail of the primary photo in the vehicle list.
  await page.goto('/flotas/fleet-1/vehiculos');
  const table = page.getByRole('table');
  await expect(table.locator('img')).toHaveCount(1);
  await expect
    .poll(() => table.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(640);
});

test('mobile offers "Tomar foto" (camera) and "Elegir de la galería"', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(VEHICLE);
  const photos = page.getByRole('region', { name: 'Fotos del camión' });
  await expect(photos.getByRole('button', { name: 'Tomar foto' })).toBeVisible();
  await expect(photos.getByRole('button', { name: 'Elegir de la galería' })).toBeVisible();
  await expect(photos.getByRole('button', { name: 'Subir fotos' })).toBeHidden();
  await expect(page.getByTestId('vehicle-photos-camera-input')).toHaveAttribute(
    'capture',
    'environment',
  );
});

test('deleting a vehicle deletes its card, photos and plate files', async ({ page }) => {
  await page.goto(VEHICLE);
  await page
    .getByTestId('vehicle-photos-input')
    .setInputFiles([await makeJpeg(page, 'a.jpg', 100)]);
  await expect(page.getByText('1 de 12 fotos')).toBeVisible();
  await page.getByTestId('plate-image-input').setInputFiles(await makePlatePng(page, 'X 1'));
  await expect(
    page.getByRole('region', { name: 'Foto de la placa' }).getByText('placa.png'),
  ).toBeVisible();
  await page.getByTestId('card-file-input').setInputFiles(await makeJpeg(page, 'tarjeta.jpg', 50));
  await expect(
    page.getByRole('region', { name: 'Tarjeta de circulación' }).getByText('tarjeta.jpg'),
  ).toBeVisible();
  expect(await countStoredFiles(page)).toBe(3);

  await page.getByRole('button', { name: 'Eliminar vehículo' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('las fotos del camión y la foto de la placa');
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/\/flotas\/fleet-1\/vehiculos/);
  await expect.poll(() => countStoredFiles(page)).toBe(0);
});
