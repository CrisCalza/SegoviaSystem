import { Link } from 'react-router';
import { TruckIcon } from '@/components/ui';
import { es } from '@/i18n/es';

export function Brand() {
  return (
    <Link
      to="/flotas"
      className="inline-flex min-h-touch items-center gap-3 rounded-control font-display text-lg font-medium"
    >
      <span className="inline-flex size-9 items-center justify-center rounded-[10px] bg-accent/16 text-accent">
        <TruckIcon />
      </span>
      {es.app.brand}
    </Link>
  );
}
