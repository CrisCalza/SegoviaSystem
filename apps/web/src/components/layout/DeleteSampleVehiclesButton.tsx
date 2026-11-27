import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FLEETS_PATH } from '@/app/paths';
import { Button, ConfirmDialog, TrashIcon, useToast } from '@/components/ui';
import { useCan } from '@/hooks/useAuth';
import { useDeleteSampleVehicles, useSampleVehicleCount } from '@/hooks/useDemo';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';

/**
 * Supabase mode only: deletes the sample vehicles of seed.sql (delete_demo_vehicles). Shown to
 * whoever has demo.delete (the Admin) while demo_vehicle_count() is above 0.
 */
export function DeleteSampleVehiclesButton({ onDone }: { onDone?: () => void }) {
  const canDelete = useCan('demo.delete');
  const count = useSampleVehicleCount(canDelete);
  const remove = useDeleteSampleVehicles();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const t = es.demo;
  const n = count.data ?? 0;

  if (!canDelete || n <= 0) return null;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        fullWidth
        className="h-auto! min-h-touch justify-start px-3 py-2 text-left text-[13px] font-medium whitespace-normal! text-muted hover:text-fg"
        icon={<TrashIcon size={18} />}
        onClick={() => setConfirming(true)}
      >
        {t.samplesButton}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t.samplesTitle}
        message={t.samplesMessage(n)}
        confirmLabel={t.samplesConfirm}
        destructive
        loading={remove.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: (deleted) => {
              setConfirming(false);
              toast.show(t.samplesDone(deleted), 'success');
              navigate(FLEETS_PATH);
              onDone?.();
            },
            onError: (error) => toast.show(errorMessage(error), 'error'),
          })
        }
      />
    </>
  );
}
