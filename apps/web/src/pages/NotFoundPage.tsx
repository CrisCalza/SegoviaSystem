import { Link } from 'react-router';
import { buttonClasses, Card } from '@/components/ui';
import { es } from '@/i18n/es';

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <Card className="w-full max-w-md text-center">
        <h1 className="text-page">{es.notFound.title}</h1>
        <p className="mt-2 text-muted">{es.notFound.description}</p>
        <Link to="/" className={`${buttonClasses('primary')} mt-6`}>
          {es.notFound.goHome}
        </Link>
      </Card>
    </main>
  );
}
