import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  evidence,
  expectNoHorizontalScroll,
  resetDemoData,
  SCREENSHOTS,
  signIn,
  WIDTHS,
} from './helpers';

/**
 * VEH-11 (Ficha → Compatibles), the /flotas panel grid (GEN-07) and the tab bar of the vehicle
 * record: boxes that never overlap, links inside their cards, no horizontal page scroll, and
 * six tabs reachable with touch, mouse and keyboard.
 */

const PANEL_WIDTHS = [360, 768, 1024, 1280, 1440, 1920] as const;
const VEHICLE = '/vehiculos/veh-1-01';

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await resetDemoData(page);
  await signIn(page);
});

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element without a box');
  return box;
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width - 0.5 &&
  b.x < a.x + a.width - 0.5 &&
  a.y < b.y + b.height - 0.5 &&
  b.y < a.y + a.height - 0.5;

const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5 &&
  inner.y + inner.height <= outer.y + outer.height + 0.5;

/** Waits for entry animations and the 600 ms count-up (skeleton pulses are infinite). */
async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity,
      ),
  );
  await page.waitForTimeout(700);
}

test('GEN-07 /flotas: six equal cards, nothing overlaps, links inside their cards', async ({
  page,
}) => {
  for (const width of PANEL_WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/flotas');
    const panel = page.getByRole('region', { name: 'Resumen de todas las flotas' });
    const stats = panel.getByTestId('stat-card');
    await expect(stats).toHaveCount(6);
    const fleets = page.getByRole('article');
    await expect(fleets).toHaveCount(2);
    await settle(page);
    await page.screenshot({ path: `${SCREENSHOTS}/flotas-${width}.png`, fullPage: true });
    await expectNoHorizontalScroll(page);

    // Columns: 1 below 640 px, 2 from 640 px, 3 from 1024 px; every card the same size.
    const statBoxes = await Promise.all((await stats.all()).map(boxOf));
    const columns = new Set(statBoxes.map((b) => Math.round(b.x))).size;
    expect(columns, `columns at ${width}px`).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);
    const [first] = statBoxes;
    for (const b of statBoxes) {
      expect(Math.abs(b.width - (first?.width ?? 0))).toBeLessThan(1);
      expect(Math.abs(b.height - (first?.height ?? 0))).toBeLessThan(1);
    }

    // No card overlaps another (summary and fleet cards together).
    const cardBoxes = [...statBoxes, ...(await Promise.all((await fleets.all()).map(boxOf)))];
    for (let i = 0; i < cardBoxes.length; i++) {
      for (let j = i + 1; j < cardBoxes.length; j++) {
        expect(
          overlaps(cardBoxes[i] as Box, cardBoxes[j] as Box),
          `cards ${i}/${j} at ${width}px`,
        ).toBe(false);
      }
    }
    // 24 px between the summary and the fleet cards.
    const panelBox = await boxOf(panel);
    const firstFleet = await boxOf(fleets.first());
    expect(Math.round(firstFleet.y - (panelBox.y + panelBox.height))).toBe(24);

    // Each summary link is its whole card, with the "Ver … →" line inside it.
    for (const [name, href] of [
      [/Repuestos bajo el mínimo/, '/inventario?bajo=1'],
      [/Órdenes de trabajo abiertas/, '/ordenes-de-trabajo?estado=activas'],
    ] as const) {
      const link = panel.getByRole('link', { name });
      await expect(link).toHaveAttribute('href', href);
      expect(inside(await boxOf(link.getByText(/^Ver /)), await boxOf(link))).toBe(true);
    }
    // Every link and button of a fleet card stays inside it, and they do not overlap.
    for (const fleet of await fleets.all()) {
      const card = await boxOf(fleet);
      const controls = await Promise.all(
        (await fleet.locator('a, button').all()).map(async (c) => {
          // The stretched title link covers the card on purpose (::after); measure its text.
          const box = await boxOf(c);
          expect(inside(box, card)).toBe(true);
          return box;
        }),
      );
      for (let i = 0; i < controls.length; i++) {
        for (let j = i + 1; j < controls.length; j++) {
          expect(overlaps(controls[i] as Box, controls[j] as Box)).toBe(false);
        }
      }
    }
  }
});

test('GEN-07 the panel figures match the filtered lists they open', async ({ page }) => {
  await page.goto('/flotas');
  const panel = page.getByRole('region', { name: 'Resumen de todas las flotas' });
  const below = panel.getByRole('link', { name: /Repuestos bajo el mínimo/ });
  await expect(below).toContainText('6');
  await below.click();
  await expect(page).toHaveURL(/\/inventario\?bajo=1$/);
  await expect(page.getByRole('switch', { name: 'Solo bajo el mínimo' })).toBeChecked();
  const table = page.getByRole('table', { name: 'Existencias' });
  await expect(table.locator('tbody tr')).toHaveCount(6);
  // Each row shows stock, minimum and the suggested quantity, and buys exactly that.
  const row = table.locator('tr', { hasText: 'FIL-ACE-004' });
  await expect(row).toContainText('Bajo el mínimo');
  await row.getByRole('link', { name: /Crear orden de compra de/ }).click();
  await expect(page).toHaveURL(/\/compras\/nueva\?repuesto=part-004&cantidad=1$/);

  await page.goto('/flotas');
  const orders = panel.getByRole('link', { name: /Órdenes de trabajo abiertas/ });
  await expect(orders).toContainText('2');
  await orders.click();
  await expect(page).toHaveURL(/estado=activas/);
  await expect(
    page.getByRole('table', { name: 'Órdenes de trabajo' }).locator('tbody tr'),
  ).toHaveCount(2);
});

/** The six tabs: short label and full accessible name. */
const TABS: Array<[string, string]> = [
  ['Datos', 'Datos'],
  ['Pilotos', 'Pilotos'],
  ['Mantenimientos', 'Mantenimientos'],
  ['Compatibles', 'Repuestos compatibles'],
  ['Órdenes', 'Órdenes de trabajo'],
  ['Historial', 'Historial de repuestos'],
];

async function expectTabBar(page: Page) {
  const list = page.getByRole('tablist', { name: 'Secciones del vehículo' });
  // No visible scrollbar (horizontal or vertical) and nothing scrolls vertically.
  const metrics = await list.evaluate((el: HTMLElement) => ({
    // offsetHeight also counts the 1 px bottom border; a scrollbar would add more.
    scrollbar:
      el.offsetHeight -
      el.clientHeight -
      parseFloat(getComputedStyle(el).borderTopWidth) -
      parseFloat(getComputedStyle(el).borderBottomWidth),
    vertical: el.scrollHeight - el.clientHeight,
    width: getComputedStyle(el).scrollbarWidth,
  }));
  expect(metrics.scrollbar).toBe(0);
  expect(metrics.vertical).toBeLessThanOrEqual(0);
  expect(metrics.width).toBe('none');
  return list;
}

/** The selected tab is fully inside the bar (the bar scrolls to keep it in view). */
async function expectSelectedVisible(list: Locator, name: string) {
  const tab = list.getByRole('tab', { name, exact: true });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => inside(await boxOf(tab), await boxOf(list))).toBe(true);
}

test('the six tabs are reachable with the keyboard and the mouse at 360, 768 and 1280 px', async ({
  page,
}) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(VEHICLE);
    const list = await expectTabBar(page);
    await expect(list.getByRole('tab')).toHaveCount(6);
    for (const [label, name] of TABS) {
      await expect(list.getByRole('tab', { name, exact: true })).toHaveText(
        new RegExp(`^${label}`),
      );
    }

    // Keyboard: arrows walk the six tabs and End / Home jump to the ends.
    await list.getByRole('tab', { name: 'Datos', exact: true }).focus();
    for (const [label, name] of TABS.slice(1)) {
      await page.keyboard.press('ArrowRight');
      await expectSelectedVisible(list, name);
      // A shortened tab shows its full name as the panel title.
      if (label !== name) {
        await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
      }
    }
    await page.keyboard.press('Home');
    await expectSelectedVisible(list, 'Datos');
    await page.keyboard.press('End');
    await expectSelectedVisible(list, 'Historial de repuestos');
    await page.keyboard.press('Home');

    // Mouse: the arrow buttons reveal hidden tabs, then a click selects each one.
    for (const [, name] of TABS) {
      const tab = list.getByRole('tab', { name, exact: true });
      for (let i = 0; i < 6 && !inside(await boxOf(tab), await boxOf(list)); i++) {
        const tabBox = await boxOf(tab);
        const listBox = await boxOf(list);
        await page
          .getByTestId(tabBox.x < listBox.x ? 'tabs-scroll-left' : 'tabs-scroll-right')
          .click();
        await page.waitForTimeout(400);
      }
      await tab.click();
      await expectSelectedVisible(list, name);
    }
    await expectNoHorizontalScroll(page);
    if (width === 360) {
      await settle(page);
      await page.screenshot({ path: `${SCREENSHOTS}/ficha-pestanas-360.png` });
    }
  }
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('the six tabs are reachable by tapping at 360, 768 and 1280 px', async ({ page }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(VEHICLE);
      const list = await expectTabBar(page);
      for (const [, name] of TABS) {
        // Tap the visible part of the tab: selecting a tab scrolls its neighbour into reach.
        const tab = list.getByRole('tab', { name, exact: true });
        const t = await boxOf(tab);
        const l = await boxOf(list);
        const left = Math.max(t.x, l.x);
        const right = Math.min(t.x + t.width, l.x + l.width);
        expect(right - left, `${name} reachable at ${width}px`).toBeGreaterThan(8);
        await page.touchscreen.tap((left + right) / 2, t.y + t.height / 2);
        await expectSelectedVisible(list, name);
      }
      await expectNoHorizontalScroll(page);
    }
  });
});

test('VEH-11 compatible parts: filters in the URL, add in batch, remove for the model', async ({
  page,
}) => {
  await page.goto('/flotas');
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  await signIn(page, 'operario@demo.segovia');
  await page.goto(`${VEHICLE}?pestana=compatibles`);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Repuestos compatibles' }),
  ).toBeVisible();
  await expect(
    page.getByText(/La compatibilidad se define por modelo: aplica a los \d+ vehículos/),
  ).toBeVisible();
  const table = page.getByRole('table', { name: /Repuestos compatibles con/ });
  const before = await table.locator('tbody tr').count();
  expect(before).toBeGreaterThanOrEqual(12);
  expect(before).toBeLessThanOrEqual(20);

  await page.getByRole('button', { name: /Solo bajo el mínimo/ }).click();
  await expect(page).toHaveURL(/mostrar=bajo/);
  await page.getByRole('button', { name: /Todos/ }).click();

  await page.getByRole('button', { name: 'Agregar repuestos compatibles' }).click();
  const dialog = page.getByRole('dialog', { name: 'Agregar repuestos compatibles' });
  await dialog.getByLabel('Buscar en el catálogo').fill('cinta');
  await dialog.getByRole('checkbox', { name: /CAR-CIN-001/ }).check();
  await expect(dialog.getByRole('status')).toContainText('Esto afecta a todos los vehículos');
  await evidence(page, 'VEH-11');
  await dialog.getByRole('button', { name: 'Agregar 1 repuesto' }).click();
  await expect(dialog).toBeHidden();
  await expect(table.locator('tbody tr')).toHaveCount(before + 1);
  // The Operario cannot remove (parts.delete).
  await expect(page.getByRole('button', { name: /^Quitar .* de compatibles$/ })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

test('VEH-11 the Compatibles tab has no horizontal scroll at 360, 768 and 1280 px', async ({
  page,
}) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${VEHICLE}?pestana=compatibles`);
    await expect(
      page.getByRole('heading', { level: 2, name: 'Repuestos compatibles' }),
    ).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});
