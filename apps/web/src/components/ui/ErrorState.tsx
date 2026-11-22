import { es } from '@/i18n/es';
import { Button } from './Button';
import { GlassPanel } from './GlassPanel';
import { AlertIcon, RefreshIcon } from './icons';

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = es.errors.loadTitle,
  description = es.errors.loadDescription,
  onRetry,
}: ErrorStateProps) {
  return (
    <GlassPanel role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 inline-flex size-14 items-center justify-center rounded-full bg-danger/16 text-danger-text">
        <AlertIcon size={26} />
      </span>
      <h2 className="text-lg">{title}</h2>
      <p className="mt-2 max-w-sm text-sm text-muted">{description}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-6" icon={<RefreshIcon />} onClick={onRetry}>
          {es.common.retry}
        </Button>
      )}
    </GlassPanel>
  );
}
