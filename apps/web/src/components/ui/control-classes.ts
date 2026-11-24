import { cn } from '@/lib/cn';

/** Shared control styles for Input, Select and Textarea. */
export const controlClasses = cn(
  'w-full rounded-control border border-control-border bg-bg px-4 text-base text-fg',
  'placeholder:text-muted transition-colors',
  'hover:border-fg focus-visible:border-primary',
  'disabled:cursor-not-allowed disabled:opacity-50',
  'aria-invalid:border-danger',
);
