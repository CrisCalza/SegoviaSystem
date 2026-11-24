import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockReducedMotion } from '@/test/motion';
import { prefersReducedMotion } from './reduced-motion';

afterEach(() => vi.unstubAllGlobals());

describe('prefersReducedMotion', () => {
  it('counts a missing matchMedia as reduced motion', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(true);
  });

  it('follows the media query', () => {
    mockReducedMotion(false);
    expect(prefersReducedMotion()).toBe(false);
    mockReducedMotion(true);
    expect(prefersReducedMotion()).toBe(true);
  });
});
