import { Link } from 'react-router';
import { buttonClasses, GlassPanel } from '@/components/ui';

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <GlassPanel className="w-full max-w-md text-center">
        <h1 className="text-3xl">Página no encontrada</h1>
        <p className="mt-2 text-muted">La dirección que buscas no existe.</p>
        <Link to="/" className={`${buttonClasses('primary')} mt-6`}>
          Ir al inicio
        </Link>
      </GlassPanel>
    </main>
  );
}
