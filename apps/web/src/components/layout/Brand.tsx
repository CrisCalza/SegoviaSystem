import { Link } from 'react-router';
import { FLEETS_PATH } from '@/app/paths';
import { cn } from '@/lib/cn';
import { Logo } from './Logo';

/** Logo linking to the fleets screen. `sidebar`: 160 px wide; `bar`: 36 px tall (mobile top bar). */
export function Brand({ variant }: { variant: 'sidebar' | 'bar' }) {
  return (
    <Link
      to={FLEETS_PATH}
      className={cn(
        'inline-flex shrink-0 items-center rounded-control bg-bg',
        variant === 'sidebar' ? 'self-center p-2' : 'min-h-touch p-1',
      )}
    >
      <Logo size={variant} />
    </Link>
  );
}
