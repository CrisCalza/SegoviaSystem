import { useEffect, useState } from 'react';
import { ENTRY_WINDOW_MS } from '@/lib/motion';

type Phase = 'before' | 'entering' | 'after';

/**
 * True from the render where `ready` first becomes true until the staggered entry is over
 * (520 ms), then false for the rest of this mount. Lists use it so they animate when their data
 * first appears on a visit, while rows that appear later (filters, search, sort, pages) don't.
 */
export function useFirstAppearance(ready: boolean): boolean {
  const [phase, setPhase] = useState<Phase>('before');
  if (ready && phase === 'before') setPhase('entering');

  useEffect(() => {
    if (phase !== 'entering') return;
    const timer = window.setTimeout(() => setPhase('after'), ENTRY_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  return phase === 'entering';
}
