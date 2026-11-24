const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * True when the user asked for reduced motion. Environments without `matchMedia` (jsdom, very
 * old browsers) count as reduced, so JavaScript-driven animations become instant there.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia(QUERY).matches;
}

/** Subscribe to changes of the reduced-motion preference (for useSyncExternalStore). */
export function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
