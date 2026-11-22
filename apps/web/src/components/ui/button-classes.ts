import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'md' | 'sm';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:brightness-110',
  secondary: 'border border-control-border text-fg hover:bg-white/8',
  danger: 'border border-danger-border text-danger-text hover:bg-danger/10',
  ghost: 'text-fg hover:bg-white/8',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'h-control px-5 text-base',
  sm: 'h-touch px-4 text-sm',
};

/** Shared classes so links can look like buttons (see ButtonLink). */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap',
    'transition-[background-color,filter] disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
  );
}
