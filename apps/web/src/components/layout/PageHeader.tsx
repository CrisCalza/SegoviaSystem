import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Actions wrap onto several lines instead of overflowing. */
  actions?: ReactNode;
  eyebrow?: ReactNode;
  /** Next to the title (e.g. the vehicle status). */
  badge?: ReactNode;
}

export function PageHeader({ title, description, actions, eyebrow, badge }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-sm text-muted">{eyebrow}</div>}
        {badge ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-page break-words">{title}</h1>
            {badge}
          </div>
        ) : (
          <h1 className="text-page break-words">{title}</h1>
        )}
        {description && <p className="mt-1 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-end gap-3">{actions}</div>}
    </div>
  );
}
