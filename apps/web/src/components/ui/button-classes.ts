import { cn } from '@/lib/cn';

export type ButtonVariant =
  'primary' | 'secondary' | 'danger' | 'danger-outline' | 'danger-ghost' | 'ghost';
export type ButtonSize = 'md' | 'sm';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'border border-control-border bg-bg text-fg hover:bg-surface',
  danger: 'bg-danger text-on-primary hover:bg-danger-hover',
  /** Secondary destructive actions (delete a file, delete a vehicle from its page). */
  'danger-outline': 'border border-danger bg-bg text-danger hover:bg-danger-tint',
  /** Icon-only or inline delete buttons in lists. */
  'danger-ghost': 'text-danger hover:bg-danger-tint',
  ghost: 'text-fg hover:bg-surface',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'h-control px-5 text-base',
  sm: 'h-touch px-4 text-sm',
};

/** Shared classes so links can look like buttons (see ButtonLink). */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap',
    // Press: shrink to 98 % in 120 ms (never with reduced motion); the focus ring is untouched.
    'transition-[color,background-color,border-color,scale] duration-(--dur-fast) ease-out',
    'motion-safe:active:scale-[0.98] disabled:active:scale-100',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
  );
}
