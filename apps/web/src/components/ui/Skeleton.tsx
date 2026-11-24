import { useEffect, useState, type ReactNode } from 'react';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';

/**
 * Skeletons only show when loading lasts longer than this. Demo data usually arrives at once,
 * and a skeleton flashing for a few milliseconds looks worse than nothing.
 */
export const SKELETON_DELAY_MS = 150;

/** One grey block with a soft opacity pulse. Purely visual. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-skeleton rounded-control bg-neutral-tint', className)}
    />
  );
}

interface LoadingSkeletonProps {
  /** Announced to screen readers right away ("Cargando"). */
  label?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Loading placeholder shaped like the content it stands for, so nothing jumps when the data
 * arrives. It takes its space at once but stays invisible for the first SKELETON_DELAY_MS.
 */
export function LoadingSkeleton({
  label = es.common.loading,
  className,
  children,
}: LoadingSkeletonProps) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), SKELETON_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-busy="true"
      data-visible={visible}
      className={cn(!visible && 'opacity-0', className)}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Rows of a table (from 640 px) or stacked cards (mobile) while a list loads. */
export function TableSkeleton({ rows = 6, label }: { rows?: number; label?: string }) {
  const items = Array.from({ length: rows }, (_, i) => i);
  return (
    <LoadingSkeleton label={label}>
      <div className="flex flex-col gap-3 sm:hidden">
        {items.map((i) => (
          <div key={i} className="card flex flex-col gap-3 rounded-card p-4">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        ))}
      </div>
      <div className="card overflow-hidden rounded-card max-sm:hidden">
        <div className="h-touch border-b border-border bg-surface" />
        {items.map((i) => (
          <div
            key={i}
            className="flex h-[61px] items-center gap-4 border-b border-border px-4 last:border-0"
          >
            <Skeleton className="h-thumb-h w-thumb-w" />
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/6" />
            <Skeleton className="ml-auto h-6 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </LoadingSkeleton>
  );
}
