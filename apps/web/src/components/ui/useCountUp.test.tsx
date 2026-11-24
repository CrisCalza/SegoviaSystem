import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COUNT_UP_MS } from '@/lib/count-up';
import { mockReducedMotion } from '@/test/motion';
import { StatCard } from './StatCard';

function shownNumber() {
  const hidden = document.querySelector('[aria-hidden="true"]');
  return hidden?.textContent ?? screen.getByText(/^\d+$|^–$/).textContent;
}

describe('StatCard count-up', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows a dash while loading, then counts from 0 to the number in 600 ms', () => {
    const { rerender } = render(<StatCard countUp label="Vehículos" value={null} />);
    expect(screen.getByText('–')).toBeInTheDocument();

    rerender(<StatCard countUp label="Vehículos" value={25} />);
    expect(shownNumber()).toBe('0');
    // Screen readers get the final number during the count.
    expect(screen.getByText('25')).toHaveClass('sr-only');

    act(() => vi.advanceTimersByTime(COUNT_UP_MS / 2));
    const middle = Number(shownNumber());
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(25);

    act(() => vi.advanceTimersByTime(COUNT_UP_MS));
    expect(screen.getByText('25')).not.toHaveClass('sr-only');
    expect(document.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('counts only once per mount: later changes show at once', () => {
    const { rerender } = render(<StatCard countUp label="Vehículos" value={25} />);
    act(() => vi.advanceTimersByTime(COUNT_UP_MS * 2));
    rerender(<StatCard countUp label="Vehículos" value={26} />);
    expect(screen.getByText('26')).toBeInTheDocument();
    expect(document.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('does not count with reduced motion or without countUp', () => {
    mockReducedMotion(true);
    const { unmount } = render(<StatCard countUp label="Vehículos" value={25} />);
    expect(screen.getByText('25')).toBeInTheDocument();
    unmount();
    mockReducedMotion(false);
    render(<StatCard label="Vehículos" value={7} />);
    expect(screen.getByText('7')).toBeInTheDocument();
  });
});
