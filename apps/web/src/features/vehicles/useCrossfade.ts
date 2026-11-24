import { useEffect, useState } from 'react';

/** Cross-fade of the main truck photo (matches --dur-crossfade). */
export const CROSSFADE_MS = 200;

/**
 * Remembers the previously shown id for 200 ms after it changes, so the old photo can stay
 * underneath while the new one fades in. Undefined when nothing is fading (also on first render).
 */
export function useCrossfade(id: string | undefined): string | undefined {
  const [layers, setLayers] = useState<{ current?: string; previous?: string }>({ current: id });
  if (layers.current !== id) setLayers({ current: id, previous: layers.current });

  useEffect(() => {
    if (!layers.previous) return;
    const timer = window.setTimeout(() => setLayers((l) => ({ current: l.current })), CROSSFADE_MS);
    return () => window.clearTimeout(timer);
  }, [layers.previous]);

  return layers.previous;
}
