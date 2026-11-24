import type { CSSProperties } from 'react';

/** Entry of pages and lists: 240 ms rise and fade (--dur-slow). */
export const ENTRY_MS = 240;
/** Delay between staggered items (--stagger). */
export const STAGGER_MS = 40;
/** At most this many items are staggered; the rest enter with the last one. */
export const MAX_STAGGERED = 8;
/** How long a staggered entry lasts from its first item to the end of the last one. */
export const ENTRY_WINDOW_MS = ENTRY_MS + STAGGER_MS * (MAX_STAGGERED - 1);

/** Stagger position of item `index` (0–7). */
export function staggerIndex(index: number): number {
  return Math.min(Math.max(0, Math.floor(index)), MAX_STAGGERED - 1);
}

/** Delay in ms of item `index` in a staggered list. */
export function staggerDelayMs(index: number): number {
  return staggerIndex(index) * STAGGER_MS;
}

/** Inline style for `animate-enter`: sets `--i`, which the utility multiplies by --stagger. */
export function staggerStyle(index: number): CSSProperties {
  return { '--i': staggerIndex(index) } as CSSProperties;
}
