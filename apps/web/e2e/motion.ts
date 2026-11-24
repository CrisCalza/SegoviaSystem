import type { Page } from '@playwright/test';

/**
 * Motion and accessibility probes for GEN-05, GEN-06 and GEN-07. They run inside the page and
 * return plain data, so the specs can assert on it and print useful failures.
 */

export interface RunningAnimation {
  name: string;
  target: string;
  durationMs: number;
}

/**
 * Animations and transitions (CSS and Web Animations) that would visibly move something: any
 * with a duration over 1 ms. With reduced motion every one of them must be instant (0.01 ms).
 */
export function visibleAnimations(page: Page): Promise<RunningAnimation[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .map((a) => {
        const effect = a.effect as KeyframeEffect | null;
        const target = effect?.target;
        const name =
          'animationName' in a
            ? String((a as CSSAnimation).animationName)
            : 'transitionProperty' in a
              ? `transition:${String((a as CSSTransition).transitionProperty)}`
              : 'animation';
        return {
          name,
          target:
            target instanceof Element
              ? `${target.tagName.toLowerCase()}.${[...target.classList].slice(0, 3).join('.')}`
              : '?',
          durationMs: Number(effect?.getComputedTiming().duration ?? 0),
        };
      })
      .filter((a) => a.durationMs > 1),
  );
}

/**
 * Collects visible animations on every frame for `ms` milliseconds (catches entries that start
 * a little after navigation, while data loads).
 */
export function animationsDuring(page: Page, ms: number): Promise<RunningAnimation[]> {
  return page.evaluate(
    (duration) =>
      new Promise<RunningAnimation[]>((resolve) => {
        const seen = new Map<string, RunningAnimation>();
        const end = performance.now() + duration;
        const tick = () => {
          for (const a of document.getAnimations()) {
            const effect = a.effect as KeyframeEffect | null;
            const ms = Number(effect?.getComputedTiming().duration ?? 0);
            if (ms <= 1) continue;
            const target = effect?.target;
            const name =
              'animationName' in a
                ? String((a as CSSAnimation).animationName)
                : `transition:${String((a as CSSTransition).transitionProperty ?? '')}`;
            const label =
              target instanceof Element
                ? `${target.tagName.toLowerCase()}.${[...target.classList].slice(0, 3).join('.')}`
                : '?';
            seen.set(`${name}@${label}`, { name, target: label, durationMs: ms });
          }
          if (performance.now() < end) requestAnimationFrame(tick);
          else resolve([...seen.values()]);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}

/** Computed transform-type properties of the first element matching `selector`. */
export function transformsOf(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return { transform: style.transform, translate: style.translate, scale: style.scale };
    });
}

/** Installs a layout-shift observer before any page script runs (CLS, ignoring input). */
export async function trackLayoutShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number; __shifts: string[] };
    w.__cls = 0;
    w.__shifts = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
          sources?: Array<{ node?: Node | null }>;
        }
      >) {
        if (entry.hadRecentInput) continue;
        w.__cls += entry.value;
        const node = entry.sources?.[0]?.node;
        w.__shifts.push(
          `${entry.value.toFixed(4)} ${node instanceof Element ? node.tagName + '.' + node.className.toString().slice(0, 60) : '?'}`,
        );
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

/** Layout shift so far in this document, and what moved. */
export function layoutShift(page: Page): Promise<{ cls: number; shifts: string[] }> {
  return page.evaluate(() => {
    const w = window as unknown as { __cls: number; __shifts: string[] };
    return { cls: w.__cls, shifts: w.__shifts };
  });
}

export interface ContrastProblem {
  text: string;
  ratio: number;
  color: string;
  background: string;
}

/**
 * WCAG contrast of every visible text on the page (or inside the open dialog), against its
 * effective background (ancestors' background colors composed). Disabled controls are exempt,
 * as WCAG allows. Returns the texts under `min`.
 */
export function contrastProblems(page: Page, min = 4.5): Promise<ContrastProblem[]> {
  return page.evaluate((minimum) => {
    type Rgba = [number, number, number, number];
    const parse = (value: string): Rgba | null => {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m?.[1]) return null;
      const parts = m[1]
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map(Number);
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    const over = (top: Rgba, bottom: Rgba): Rgba => {
      const a = top[3] + bottom[3] * (1 - top[3]);
      if (a === 0) return [0, 0, 0, 0];
      const mix = (i: number) => (top[i]! * top[3] + bottom[i]! * bottom[3] * (1 - top[3])) / a;
      return [mix(0), mix(1), mix(2), a];
    };
    const luminance = ([r, g, b]: Rgba) => {
      const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const backgroundOf = (el: Element): Rgba => {
      const layers: Rgba[] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const bg = parse(getComputedStyle(node).backgroundColor);
        if (bg && bg[3] > 0) {
          layers.push(bg);
          if (bg[3] >= 1) break;
        }
      }
      let result: Rgba = [255, 255, 255, 1];
      for (const layer of layers.reverse()) result = over(layer, result);
      return result;
    };

    const dialog = document.querySelector('dialog[open]');
    const root = dialog ?? document.body;
    const problems: Array<{ text: string; ratio: number; color: string; background: string }> = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const checked = new Set<Element>();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      const text = node.textContent?.trim();
      if (!el || !text || checked.has(el)) continue;
      checked.add(el);
      if (el.closest('[aria-hidden="true"] , .sr-only, script, style, option, title')) continue;
      if (el.closest('button:disabled, [aria-disabled="true"], input:disabled')) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (rect.width < 2 || rect.height < 2 || style.visibility === 'hidden') continue;
      const fg = parse(style.color);
      if (!fg) continue;
      const bg = backgroundOf(el);
      const color = over(fg, bg);
      const [l1, l2] = [luminance(color), luminance(bg)].sort((a, b) => b - a) as [number, number];
      const ratio = (l1 + 0.05) / (l2 + 0.05);
      if (ratio < minimum) {
        problems.push({
          text: text.slice(0, 40),
          ratio: Math.round(ratio * 100) / 100,
          color: style.color,
          background: `rgb(${bg.slice(0, 3).map(Math.round).join(', ')})`,
        });
      }
    }
    return problems;
  }, min);
}
