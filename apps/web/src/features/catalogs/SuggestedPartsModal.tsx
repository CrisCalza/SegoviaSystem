import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Input, Modal, PlusIcon, Select, TrashIcon, useToast } from '@/components/ui';
import { useDataServices } from '@/data';
import type { MaintenanceType } from '@/domain';
import { useParts } from '@/features/parts/api';
import { queryKeys } from '@/hooks/query-keys';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useMaintenanceTypeParts } from './type-parts-api';

/** Catálogos → Tipos de mantenimiento → Repuestos sugeridos (catalogs.manage, process 2). */
export function SuggestedPartsModal({
  type,
  onClose,
}: {
  type: MaintenanceType | null;
  onClose: () => void;
}) {
  const t = es.catalogs.suggested;
  const { maintenanceTypeParts } = useDataServices();
  const queryClient = useQueryClient();
  const list = useMaintenanceTypeParts(type?.id);
  const parts = useParts();
  const toast = useToast();
  const [partId, setPartId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.maintenanceTypeParts });
  const fail = (error: unknown) => toast.show(errorMessage(error), 'error');
  const set = useMutation({
    mutationFn: (v: { partId: string; quantity: number }) =>
      maintenanceTypeParts.set(type?.id ?? '', v.partId, v.quantity),
    onSuccess: refresh,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id: string) => maintenanceTypeParts.remove(type?.id ?? '', id),
    onSuccess: refresh,
    onError: fail,
  });
  const rows = list.data ?? [];
  const partOf = (id: string) => parts.data?.find((p) => p.id === id);

  return (
    <Modal
      open={type !== null}
      onClose={onClose}
      title={t.title(type?.name ?? '')}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {es.common.close}
        </Button>
      }
    >
      <p className="mb-4 text-sm text-muted">{t.hint}</p>
      {rows.length === 0 ? (
        <p className="mb-4 text-muted">{t.empty}</p>
      ) : (
        <ul className="mb-4 flex flex-col gap-2">
          {rows.map((r) => (
            <li
              key={r.partId}
              className="flex items-center gap-3 rounded-control border border-border p-3"
            >
              <span className="min-w-0 flex-1">
                {partOf(r.partId)?.internalCode} · {partOf(r.partId)?.name}
              </span>
              <span className="font-semibold">{r.quantity}</span>
              <Button
                variant="danger-ghost"
                size="sm"
                icon={<TrashIcon />}
                aria-label={t.remove(partOf(r.partId)?.name ?? '')}
                onClick={() => remove.mutate(r.partId)}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
        <Select
          label={t.part}
          placeholder={es.vehicles.select}
          options={(parts.data ?? [])
            .filter((p) => p.isActive && !rows.some((r) => r.partId === p.id))
            .map((p) => ({ value: p.id, label: `${p.internalCode} · ${p.name}` }))}
          value={partId}
          onChange={(e) => setPartId(e.target.value)}
        />
        <Input
          label={t.quantity}
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <Button
          variant="secondary"
          icon={<PlusIcon />}
          disabled={!partId}
          loading={set.isPending}
          onClick={() =>
            set.mutate(
              { partId, quantity: Number(quantity.replace(',', '.')) },
              {
                onSuccess: () => {
                  setPartId('');
                  setQuantity('1');
                },
              },
            )
          }
        >
          {t.add}
        </Button>
      </div>
    </Modal>
  );
}
