import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { purchasePath, workOrderPath } from '@/app/paths';
import { Button, Modal, Select, useToast } from '@/components/ui';
import { useDataServices } from '@/data';
import { type ApproveDiagnosisResult, type Maintenance } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { queryKeys } from '@/hooks/query-keys';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';

/**
 * Pestaña Mantenimientos → Crear orden de trabajo (process 2): the order of a scheduled
 * maintenance with the suggested parts of its type, and the draft purchase of shortages.
 */
export function CreateMaintenanceOrderModal({
  maintenance,
  onClose,
}: {
  maintenance: Maintenance | null;
  onClose: () => void;
}) {
  const t = es.workshop.maintenanceOrder;
  const { workOrders } = useDataServices();
  const queryClient = useQueryClient();
  const employees = useEmployees();
  const toast = useToast();
  const [mechanicId, setMechanicId] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ApproveDiagnosisResult | null>(null);
  const create = useMutation({
    mutationFn: (v: { maintenanceId: string; mechanicId: string }) =>
      workOrders.createForMaintenance(v.maintenanceId, v.mechanicId),
    onSuccess: () =>
      Promise.all(
        [queryKeys.workOrders, queryKeys.purchases, queryKeys.maintenances].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
  const close = () => {
    setMechanicId('');
    setError('');
    setResult(null);
    onClose();
  };
  const mechanics = (employees.data ?? []).filter((e) => e.isActive && e.roleCode === 'mechanic');

  return (
    <Modal
      open={maintenance !== null}
      onClose={close}
      title={t.title}
      footer={
        result ? (
          <Button onClick={close}>{es.common.close}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              {es.common.cancel}
            </Button>
            <Button
              loading={create.isPending}
              disabled={!mechanicId}
              onClick={() =>
                maintenance &&
                create.mutate(
                  { maintenanceId: maintenance.id, mechanicId },
                  {
                    onSuccess: (created) => {
                      setResult(created);
                      toast.show(t.created, 'success');
                    },
                    onError: (e) => setError(errorMessage(e)),
                  },
                )
              }
            >
              {t.create}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <ul className="flex flex-col gap-2">
          <li>
            <Link
              to={workOrderPath(result.workOrderId)}
              className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline"
            >
              {t.openOrder}
            </Link>
          </li>
          {result.purchaseOrderIds.map((id) => (
            <li key={id}>
              <Link
                to={purchasePath(id)}
                className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t.openPurchase}
              </Link>
            </li>
          ))}
          {result.shortagesWithoutSupplier.length > 0 && (
            <li role="status" className="text-sm">
              {t.withoutSupplier(result.shortagesWithoutSupplier.length)}
            </li>
          )}
        </ul>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">{t.hint(maintenance?.title ?? '')}</p>
          <Select
            label={t.mechanic}
            required
            placeholder={es.vehicles.select}
            options={mechanics.map((e) => ({ value: e.id, label: e.fullName }))}
            value={mechanicId}
            onChange={(e) => setMechanicId(e.target.value)}
          />
          {error && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {error}
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
