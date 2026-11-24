import type { ComponentPropsWithoutRef, ElementType } from 'react';
import { cn } from '@/lib/cn';

type GlassPanelProps<T extends ElementType> = {
  as?: T;
  padded?: boolean;
} & Omit<ComponentPropsWithoutRef<T>, 'as'>;

export function GlassPanel<T extends ElementType = 'div'>({
  as,
  padded = true,
  className,
  ...props
}: GlassPanelProps<T>) {
  const Component: ElementType = as ?? 'div';
  return (
    <Component
      className={cn('glass rounded-panel', padded && 'p-5 sm:p-6', className)}
      {...props}
    />
  );
}
