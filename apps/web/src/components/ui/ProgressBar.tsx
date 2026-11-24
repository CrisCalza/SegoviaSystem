import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { prefersReducedMotion } from '@/lib/reduced-motion';

interface ProgressBarProps {
  /** Fraction from 0 to 1. */
  value: number;
  label: string;
  className?: string;
}

/**
 * Horizontal bar drawn with `transform: scaleX` (no layout work). On mount it grows from zero to
 * its value in 600 ms; later changes (upload progress) take 180 ms. Reduced motion: no growth.
 */
export function ProgressBar({ value, label, className }: ProgressBarProps) {
  const fraction = Math.min(1, Math.max(0, value));
  const percent = Math.round(fraction * 100);
  const [grown, setGrown] = useState(prefersReducedMotion);
  const [settled, setSettled] = useState(prefersReducedMotion);

  useEffect(() => {
    if (grown) return;
    // Paint once at zero, then grow.
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, [grown]);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-medium tabular-nums">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-border"
      >
        <div
          data-testid="progress-fill"
          className={cn(
            'h-full w-full origin-left bg-primary transition-transform ease-out',
            settled ? 'duration-(--dur-base)' : 'duration-(--dur-progress)',
          )}
          style={{ transform: `scaleX(${grown ? fraction : 0})` }}
          onTransitionEnd={() => setSettled(true)}
        />
      </div>
    </div>
  );
}
