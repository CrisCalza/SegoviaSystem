import { cn } from '@/lib/cn';

/** A license plate drawn like a plate: black border, 6 px corners, semibold. `lg` in the vehicle record. */
export function PlateTag({
  plate,
  size = 'md',
  className,
}: {
  plate: string;
  size?: 'md' | 'lg';
  className?: string;
}) {
  return <span className={cn('plate', size === 'lg' && 'plate-lg', className)}>{plate}</span>;
}
