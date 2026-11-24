import { useEffect, useState } from 'react';
import { COUNT_UP_MS, countUpValue } from '@/lib/count-up';
import { prefersReducedMotion } from '@/lib/reduced-motion';

type Phase = 'waiting' | 'running' | 'done';

/**
 * Counts from 0 up to `target` in 600 ms the first time the number is known in this mount (one
 * visit); later changes show at once. Null (still loading) stays null. Reduced motion: no count.
 */
export function useCountUp(target: number | null, enabled = true): number | null {
  const [state, setState] = useState<{ phase: Phase; value: number }>(() => ({
    phase: enabled && !prefersReducedMotion() ? 'waiting' : 'done',
    value: 0,
  }));

  const ready = target !== null;
  useEffect(() => {
    if (state.phase !== 'waiting' || !ready || target === null) return;
    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= COUNT_UP_MS) {
        setState({ phase: 'done', value: target });
        return;
      }
      setState({ phase: 'running', value: countUpValue(target, elapsed) });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Only the first known value starts the count; later ones are shown directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (target === null) return null;
  return state.phase === 'done' ? target : state.value;
}
