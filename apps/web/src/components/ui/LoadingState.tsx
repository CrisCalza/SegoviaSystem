import { es } from '@/i18n/es';
import { Spinner } from './Spinner';

/** Centered spinner for a whole section or page while data loads. */
export function LoadingState({ label = es.common.loading }: { label?: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center text-primary">
      <Spinner size={32} label={label} />
    </div>
  );
}
