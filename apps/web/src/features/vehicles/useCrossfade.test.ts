import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CROSSFADE_MS, useCrossfade } from './useCrossfade';

describe('useCrossfade', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps the previous photo for 200 ms after a change, nothing on first render', () => {
    const { result, rerender } = renderHook(({ id }) => useCrossfade(id), {
      initialProps: { id: 'a' as string | undefined },
    });
    expect(result.current).toBeUndefined();

    rerender({ id: 'b' });
    expect(result.current).toBe('a');
    act(() => vi.advanceTimersByTime(CROSSFADE_MS - 1));
    expect(result.current).toBe('a');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBeUndefined();
  });

  it('a quick second change fades from the latest photo', () => {
    const { result, rerender } = renderHook(({ id }) => useCrossfade(id), {
      initialProps: { id: 'a' as string | undefined },
    });
    rerender({ id: 'b' });
    act(() => vi.advanceTimersByTime(50));
    rerender({ id: 'c' });
    expect(result.current).toBe('b');
    act(() => vi.advanceTimersByTime(CROSSFADE_MS));
    expect(result.current).toBeUndefined();
  });
});
