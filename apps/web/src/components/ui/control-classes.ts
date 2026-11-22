import { cn } from '@/lib/cn';

/** Shared control styles for Input, Select and Textarea. */
export const controlClasses = cn(
  'w-full rounded-control border border-control-border bg-field px-4 text-base text-fg',
  'placeholder:text-muted/70 transition-colors',
  'hover:border-white/35 focus-visible:border-accent',
  'disabled:cursor-not-allowed disabled:opacity-50',
  'aria-invalid:border-danger-border',
);
