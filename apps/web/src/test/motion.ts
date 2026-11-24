import { vi } from 'vitest';

/**
 * Make `matchMedia` report full motion (or reduced motion) for tests of animations.
 * Without this, jsdom has no matchMedia and every JS-driven animation is instant.
 */
export function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduce : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}
