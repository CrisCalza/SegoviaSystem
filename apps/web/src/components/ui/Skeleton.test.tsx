import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadingSkeleton, Skeleton, SKELETON_DELAY_MS, TableSkeleton } from './Skeleton';

describe('Skeletons', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits about 150 ms before showing, so instant data never flashes', () => {
    expect(SKELETON_DELAY_MS).toBe(150);
    render(
      <LoadingSkeleton>
        <Skeleton className="h-5" />
      </LoadingSkeleton>,
    );
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Cargando');
    // Takes its space and is announced at once, but is invisible.
    expect(status).toHaveAttribute('data-visible', 'false');
    expect(status).toHaveClass('opacity-0');

    act(() => vi.advanceTimersByTime(SKELETON_DELAY_MS - 1));
    expect(status).toHaveClass('opacity-0');

    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveAttribute('data-visible', 'true');
    expect(status).not.toHaveClass('opacity-0');
  });

  it('never shows if the data arrives before the delay', () => {
    const { unmount } = render(<TableSkeleton />);
    act(() => vi.advanceTimersByTime(SKELETON_DELAY_MS / 2));
    expect(screen.getByRole('status')).toHaveClass('opacity-0');
    unmount();
    // No timer left behind that would update an unmounted component.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('blocks pulse and are hidden from screen readers; no spinner', () => {
    render(<TableSkeleton rows={2} />);
    const blocks = document.querySelectorAll('.animate-skeleton');
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) expect(block).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.animate-spin')).toBeNull();
  });
});
