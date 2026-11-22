import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, EmptyState, ErrorState, LoadingState, PlusIcon } from '@/components/ui';
import type { FleetWithStats } from '@/domain';
import { es } from '@/i18n/es';
import { useFleetsWithStats } from './api';
import { DeleteFleetDialog } from './DeleteFleetDialog';
import { FleetCard } from './FleetCard';
import { FleetFormModal } from './FleetFormModal';

type FormState = { open: false } | { open: true; fleet: FleetWithStats | null };

export function FleetsPage() {
  const t = es.fleets;
  const fleets = useFleetsWithStats();
  const [form, setForm] = useState<FormState>({ open: false });
  const [toDelete, setToDelete] = useState<FleetWithStats | null>(null);

  const newFleetButton = (
    <Button icon={<PlusIcon />} onClick={() => setForm({ open: true, fleet: null })}>
      {t.newFleet}
    </Button>
  );

  return (
    <>
      <PageHeader title={t.title} description={t.description} actions={newFleetButton} />

      {fleets.isPending ? (
        <LoadingState />
      ) : fleets.isError ? (
        <ErrorState onRetry={() => fleets.refetch()} />
      ) : fleets.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} action={newFleetButton} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fleets.data.map((fleet) => (
            <li key={fleet.id}>
              <FleetCard
                fleet={fleet}
                onEdit={() => setForm({ open: true, fleet })}
                onDelete={() => setToDelete(fleet)}
              />
            </li>
          ))}
        </ul>
      )}

      <FleetFormModal
        open={form.open}
        fleet={form.open ? form.fleet : null}
        onClose={() => setForm({ open: false })}
      />
      <DeleteFleetDialog fleet={toDelete} onClose={() => setToDelete(null)} />
    </>
  );
}
