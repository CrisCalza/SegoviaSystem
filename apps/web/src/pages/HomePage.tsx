import { Link } from 'react-router';
import { buttonClasses, GlassPanel, TruckIcon } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useAuth';

export function HomePage() {
  const { data: user } = useCurrentUser();

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <GlassPanel className="w-full max-w-xl px-6 py-10 text-center sm:px-12 sm:py-14">
        <span className="mx-auto mb-6 inline-flex size-14 items-center justify-center rounded-2xl bg-accent/16 text-accent">
          <TruckIcon size={28} />
        </span>
        <h1 className="text-4xl sm:text-5xl">Plataforma Segovia</h1>
        <p className="mx-auto mt-4 max-w-md text-muted">
          Entregas de última milla y gestión de flota de Transporte Segovia.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to={user ? '/flotas' : '/login'} className={buttonClasses('primary')}>
            {user ? 'Ir a flotas' : 'Iniciar sesión'}
          </Link>
          {import.meta.env.DEV && (
            <Link to="/diseno" className={buttonClasses('secondary')}>
              Ver sistema de diseño
            </Link>
          )}
        </div>
      </GlassPanel>
    </main>
  );
}
