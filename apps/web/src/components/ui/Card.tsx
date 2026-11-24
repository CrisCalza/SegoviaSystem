import type { ComponentPropsWithoutRef, ElementType } from 'react';
import { cn } from '@/lib/cn';

type CardProps<T extends ElementType> = {
  as?: T;
  padded?: boolean;
} & Omit<ComponentPropsWithoutRef<T>, 'as'>;

export function Card<T extends ElementType = 'div'>({
  as,
  padded = true,
  className,
  ...props
}: CardProps<T>) {
  const Component: ElementType = as ?? 'div';
  return (
    <Component className={cn('card rounded-card', padded && 'p-5 sm:p-6', className)} {...props} />
  );
}
