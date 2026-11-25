import { expect, type Page } from '@playwright/test';

export const SCREENSHOTS = '../../docs/screenshots';
export const WIDTHS = [360, 768, 1280] as const;

/** Password of the sample accounts (demo mode only). */
export const DEMO_PASSWORD = 'demo1234';

/** Signs in with a sample account (default: the Admin). */
export async function signIn(page: Page, email = 'admin@demo.segovia') {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Iniciar sesión');
}

/** Evidence screenshot of a feature: docs/screenshots/feature-<ID>.png, once the page settled. */
export async function evidence(page: Page, id: string) {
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

/** Clears the demo data and files (localStorage + IndexedDB) so the app re-seeds. */
export async function resetDemoData(page: Page) {
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase('segovia-mock-files');
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  });
}

/** A JPEG drawn in the browser (a simple truck-like scene) for upload tests. */
export async function makeJpeg(page: Page, name: string, hue: number) {
  const base64 = await page.evaluate((h) => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2D context');
    ctx.fillStyle = `hsl(${h} 45% 82%)`;
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = `hsl(${h} 60% 35%)`;
    ctx.fillRect(80, 160, 320, 180);
    ctx.fillRect(400, 220, 150, 120);
    ctx.fillStyle = '#222';
    for (const x of [170, 470]) {
      ctx.beginPath();
      ctx.arc(x, 350, 38, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
  }, hue);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

/** A plate-like PNG. */
export async function makePlatePng(page: Page, text: string, name = 'placa.png') {
  const base64 = await page.evaluate((plate) => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2D context');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 600, 300);
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 12;
    ctx.strokeRect(20, 20, 560, 260);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 96px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plate, 300, 160);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  }, text);
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

/** Number of files stored in the mock file storage (IndexedDB). */
export function countStoredFiles(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('segovia-mock-files');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('files')) return resolve(0);
          const req = db.transaction('files', 'readonly').objectStore('files').count();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

/** Fails if the page scrolls horizontally. */
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
