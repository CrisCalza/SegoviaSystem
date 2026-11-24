import { useId } from 'react';
import { cn } from '@/lib/cn';

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/** Accessible on/off switch (role="switch"). The whole row is a 44 px touch target. */
export function Switch({ label, checked, onChange, disabled, className }: SwitchProps) {
  const labelId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex min-h-touch items-center gap-3 rounded-control px-1 text-sm font-medium disabled:opacity-50',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors',
          checked ? 'border-primary bg-primary' : 'border-control-border bg-bg',
        )}
      >
        <span
          className={cn(
            'absolute size-4 rounded-full transition-transform motion-reduce:transition-none',
            checked ? 'translate-x-6 bg-on-primary' : 'translate-x-1 bg-muted',
          )}
        />
      </span>
      <span id={labelId}>{label}</span>
    </button>
  );
}
