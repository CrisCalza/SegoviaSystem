import { Link } from 'react-router';
import { buttonClasses, GlassPanel } from '@/components/ui';
import { es } from '@/i18n/es';

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <GlassPanel className="w-full max-w-md text-center">
        <h1 className="text-3xl">{es.notFound.title}</h1>
        <p className="mt-2 text-muted">{es.notFound.description}</p>
        <Link to="/" className={`${buttonClasses('primary')} mt-6`}>
          {es.notFound.goHome}
        </Link>
      </GlassPanel>
    </main>
  );
}
