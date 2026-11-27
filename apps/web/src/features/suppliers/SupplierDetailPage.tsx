import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { SUPPLIERS_PATH } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Skeleton,
  Tabs,
  TrashIcon,
  useToast,
} from '@/components/ui';
import { RuleError } from '@/data';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useDeleteSupplier, useSupplier, useUpdateSupplier } from './api';
import { SupplierForm } from './SupplierForm';
import { BranchesTab, SalespeopleTab, SupplierPartsTab } from './SupplierTabs';

const TABS = ['datos', 'sucursales', 'vendedores', 'repuestos'] as const;
type SupplierTab = (typeof TABS)[number];

/** /proveedores/:id with the tabs of process 8 (Datos, Sucursales, Vendedores, Repuestos). */
export function SupplierDetailPage() {
  const t = es.suppliers;
  const { supplierId = '' } = useParams();
  const supplier = useSupplier(supplierId);
  const update = useUpdateSupplier();
  const remove = useDeleteSupplier();
  const canManage = useCan('suppliers.manage');
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const raw = params.get('pestana') ?? '';
  const tab: SupplierTab = (TABS as readonly string[]).includes(raw)
    ? (raw as SupplierTab)
    : 'datos';
  const [deleting, setDeleting] = useState(false);

  if (supplier.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </LoadingSkeleton>
    );
  }
  if (supplier.isError) return <ErrorState onRetry={() => void supplier.refetch()} />;
  if (!supplier.data) {
    return (
      <EmptyState
        title={t.notFoundTitle}
        description={t.notFoundDescription}
        action={
          <Link to={SUPPLIERS_PATH} className="text-primary underline underline-offset-4">
            {t.title}
          </Link>
        }
      />
    );
  }
  const s = supplier.data;

  const setTab = (next: string) =>
    setParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (next === 'datos') updated.delete('pestana');
        else updated.set('pestana', next);
        return updated;
      },
      { replace: true },
    );

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: SUPPLIERS_PATH }, { label: s.name }]}
      />
      <PageHeader
        title={s.name}
        description={s.taxId ?? undefined}
        badge={
          s.isActive ? (
            <Badge tone="primary">{t.active}</Badge>
          ) : (
            <Badge tone="neutral">{t.inactive}</Badge>
          )
        }
        actions={
          canManage ? (
            <Button variant="danger-outline" icon={<TrashIcon />} onClick={() => setDeleting(true)}>
              {es.common.delete}
            </Button>
          ) : undefined
        }
      />
      <Tabs
        label={t.tabs.label}
        value={tab}
        onChange={setTab}
        items={[
          {
            id: 'datos',
            label: t.tabs.data,
            content: (
              <Card className="max-w-3xl">
                <SupplierForm
                  key={s.updatedAt}
                  supplier={s}
                  readOnly={!canManage}
                  submitLabel={es.common.save}
                  onSubmit={async (values) => {
                    await update.mutateAsync({ id: s.id, input: values });
                    toast.show(t.saved, 'success');
                  }}
                />
              </Card>
            ),
          },
          { id: 'sucursales', label: t.tabs.branches, content: <BranchesTab supplierId={s.id} /> },
          {
            id: 'vendedores',
            label: t.tabs.salespeople,
            content: <SalespeopleTab supplierId={s.id} />,
          },
          { id: 'repuestos', label: t.tabs.parts, content: <SupplierPartsTab supplierId={s.id} /> },
        ]}
      />
      <ConfirmDialog
        open={deleting}
        title={t.deleteTitle}
        message={t.deleteMessage(s.name)}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setDeleting(false)}
        onConfirm={() =>
          remove.mutate(s.id, {
            onSuccess: () => {
              toast.show(t.deleted(s.name), 'success');
              navigate(SUPPLIERS_PATH);
            },
            onError: (error) => {
              setDeleting(false);
              toast.show(
                error instanceof RuleError && error.code === 'in_use'
                  ? t.inUseMessage
                  : errorMessage(error),
                'error',
              );
            },
          })
        }
      />
    </>
  );
}
