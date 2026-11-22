import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { ChevronRightIcon, EmptyState, Spinner, TruckIcon } from '@/components/ui';
import { useFleets } from '@/hooks/useFleets';

export function FleetSelectPage() {
  const { data: fleets, isPending, error } = useFleets();

  return (
    <>
      <PageHeader title="Flotas" description="Selecciona una flota para ver sus vehículos." />

      {isPending && <Spinner size={28} />}
      {error && (
        <p role="alert" className="text-danger-text">
          No se pudieron cargar las flotas.
        </p>
      )}
      {fleets && fleets.length === 0 && (
        <EmptyState
          title="No hay flotas"
          description="Todavía no se ha registrado ninguna flota."
        />
      )}

      {fleets && fleets.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fleets.map((fleet) => (
            <li key={fleet.id}>
              <Link
                to={`/flotas/${fleet.id}`}
                className="glass group flex h-full min-h-32 items-start gap-4 rounded-panel p-5 transition-colors hover:border-accent/60 hover:bg-white/8 sm:p-6"
              >
                <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/16 text-accent">
                  <TruckIcon size={24} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-medium break-words">
                    {fleet.name}
                  </span>
                  {fleet.description && (
                    <span className="mt-1 block text-sm text-muted">{fleet.description}</span>
                  )}
                </span>
                <ChevronRightIcon className="mt-3 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
