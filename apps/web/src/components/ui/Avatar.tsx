import { initialsOf } from '@/lib/initials';
import { cn } from '@/lib/cn';

/** Round avatar with the person's initials (blue on a light blue tint). Decorative: the name is shown next to it. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-tint font-display text-sm font-semibold text-primary',
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
