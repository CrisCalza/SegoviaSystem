import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FLEETS_PATH } from '@/app/paths';
import { Button, ConfirmDialog, RefreshIcon, useToast } from '@/components/ui';
import { useCan } from '@/hooks/useAuth';
import { useIsDemoMode, useResetDemoData } from '@/hooks/useDemo';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';

/** Discreet sidebar button, rendered only in mock mode and only for the Admin (demo.delete). */
export function ResetDemoDataButton({ onDone }: { onDone?: () => void }) {
  const isDemo = useIsDemoMode();
  const canReset = useCan('demo.delete');
  const reset = useResetDemoData();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const t = es.demo;

  if (!isDemo || !canReset) return null;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        fullWidth
        className="h-auto! min-h-touch justify-start px-3 py-2 text-left text-[13px] font-medium whitespace-normal! text-muted hover:text-fg"
        icon={<RefreshIcon size={18} />}
        onClick={() => setConfirming(true)}
      >
        {t.resetButton}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t.resetTitle}
        message={t.resetMessage}
        confirmLabel={t.resetConfirm}
        destructive
        loading={reset.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: () => {
              setConfirming(false);
              toast.show(t.resetDone, 'success');
              // Ids created after the seed no longer exist: go back to a page that always does.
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
