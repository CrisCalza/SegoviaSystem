import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockReducedMotion } from '@/test/motion';
import { ProgressBar } from './ProgressBar';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ProgressBar', () => {
  it('grows from zero to its value with a transform, then reports it', () => {
    vi.useFakeTimers();
    mockReducedMotion(false);
    render(<ProgressBar value={0.74} label="Vehículos al día" />);
    const fill = screen.getByTestId('progress-fill');
    expect(fill.style.transform).toBe('scaleX(0)');
    expect(fill).toHaveClass('duration-(--dur-progress)');
    act(() => vi.advanceTimersToNextFrame());
    expect(fill.style.transform).toBe('scaleX(0.74)');
    expect(fill.style.width).toBe('');
    expect(screen.getByRole('progressbar', { name: 'Vehículos al día' })).toHaveAttribute(
      'aria-valuenow',
      '74',
    );
  });

  it('with reduced motion starts at its value', () => {
    mockReducedMotion(true);
    render(<ProgressBar value={0.5} label="Subiendo" />);
    expect(screen.getByTestId('progress-fill').style.transform).toBe('scaleX(0.5)');
  });
});
