import logoUrl from '@/assets/logo-segovia.png';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';

/** Logo sizes: sidebar (148 px wide), mobile bar (36 px tall) and login (large). */
const SIZES = {
  sidebar: 'w-logo',
  bar: 'h-9 w-auto',
  login: 'w-56 sm:w-72',
  compact: 'w-24',
} as const;

interface LogoProps {
  size: keyof typeof SIZES;
  className?: string;
  /** Decorative when a nearby text already names the company. */
  decorative?: boolean;
}

/**
 * Company logo. Never stretched or recolored: fixed aspect ratio (square source) and only on white.
 * Keep a clear space around it (the wrappers add padding).
 */
export function Logo({ size, className, decorative = false }: LogoProps) {
  return (
    <img
      src={logoUrl}
      alt={decorative ? '' : es.app.logoAlt}
      width={389}
      height={389}
      className={cn('aspect-square shrink-0 object-contain', SIZES[size], className)}
    />
  );
}
