/** Duration of the fleet summary count-up (matches --dur-count). */
export const COUNT_UP_MS = 600;

/** Ease-out cubic: fast start, gentle stop. */
export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

/** Whole number shown `elapsedMs` into a count from 0 up to `target`. */
export function countUpValue(target: number, elapsedMs: number, durationMs = COUNT_UP_MS): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return target;
  return Math.round(target * easeOutCubic(elapsedMs / durationMs));
}
