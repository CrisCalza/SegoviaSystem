import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/** Group of related fields with a title. One column on mobile, two from tablet up. */
export function FormSection({ title, description, children, className }: FormSectionProps) {
  return (
    <fieldset
      className={cn('min-w-0 border-t border-border pt-5 first:border-0 first:pt-0', className)}
    >
      <legend className="float-left mb-4 w-full font-display text-lg font-semibold">
        {title}
        {description && (
          <span className="mt-1 block font-sans text-sm font-normal text-muted">{description}</span>
        )}
      </legend>
      <div className="clear-both grid gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
