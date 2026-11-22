import type { ReactNode } from 'react';
import { GlassPanel } from './GlassPanel';
import { InboxIcon } from './icons';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <GlassPanel className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 inline-flex size-14 items-center justify-center rounded-full bg-accent/16 text-accent">
        {icon ?? <InboxIcon size={26} />}
      </span>
      <h3 className="text-lg">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </GlassPanel>
  );
}
