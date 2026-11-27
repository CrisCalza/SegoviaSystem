import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PARTS_PATH, supplierPath } from '@/app/paths';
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
  TrashIcon,
  useToast,
} from '@/components/ui';
import { RuleError } from '@/data';
import { useCatalog } from '@/features/catalogs/api';
import { useSupplierParts, useSuppliers } from '@/features/suppliers/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatDate, formatUsd } from '@/lib/format';
import { useDeletePart, usePart, useUpdatePart } from './api';
import { CompatibilityPanel } from './CompatibilityPanel';
import { PartFilesPanel } from './PartFilesPanel';
import { PartForm } from './PartForm';

/** /repuestos/:id: data, files, compatible models and the suppliers that sell it. */
export function PartDetailPage() {
  const t = es.parts;
  const { partId = '' } = useParams();
  const part = usePart(partId);
  const categories = useCatalog('partCategories');
  const units = useCatalog('units');
  const update = useUpdatePart();
  const remove = useDeletePart();
  const canEdit = useCan('parts.edit');
  const canDelete = useCan('parts.delete');
  const toast = useToast();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [inUse, setInUse] = useState(false);

  if (part.isPending || categories.isPending || units.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </LoadingSkeleton>
    );
  }
  if (part.isError || categories.isError || units.isError) {
    return <ErrorState onRetry={() => void part.refetch()} />;
  }
  if (!part.data) {
    return (
      <EmptyState
        title={t.notFoundTitle}
        description={t.notFoundDescription}
        action={
          <Link to={PARTS_PATH} className="text-primary underline underline-offset-4">
            {t.title}
          </Link>
        }
      />
    );
  }
  const p = part.data;

  function confirmDelete() {
    remove.mutate(p.id, {
      onSuccess: () => {
        toast.show(t.deleted(p.name), 'success');
        navigate(PARTS_PATH);
      },
      onError: (error) => {
        setDeleting(false);
        if (error instanceof RuleError && error.code === 'in_use') setInUse(true);
        else toast.show(errorMessage(error), 'error');
      },
    });
  }

  function deactivate() {
    update.mutate(
      { id: p.id, input: { isActive: false } },
      {
        onSuccess: () => {
          setInUse(false);
          toast.show(t.deactivated(p.name), 'success');
        },
        onError: (error) => toast.show(errorMessage(error), 'error'),
      },
    );
  }

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: PARTS_PATH }, { label: p.internalCode }]}
      />
      <PageHeader
        title={p.name}
        description={p.internalCode}
        badge={
          p.isActive ? (
            <Badge tone="primary">{t.active}</Badge>
          ) : (
            <Badge tone="neutral">{t.inactive}</Badge>
          )
        }
        actions={
          canDelete ? (
            <Button variant="danger-outline" icon={<TrashIcon />} onClick={() => setDeleting(true)}>
              {es.common.delete}
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="mb-4 font-display text-section">{t.dataTitle}</h2>
            <PartForm
              key={p.updatedAt}
              part={p}
              categories={categories.data}
              units={units.data}
              readOnly={!canEdit}
              submitLabel={es.common.save}
              onSubmit={async (values) => {
                await update.mutateAsync({ id: p.id, input: values });
                toast.show(t.saved, 'success');
              }}
            />
          </Card>
          <SuppliersOfPart partId={p.id} />
        </div>
        <div className="flex flex-col gap-6">
          <PartFilesPanel partId={p.id} />
          <CompatibilityPanel partId={p.id} />
        </div>
      </div>

      <ConfirmDialog
        open={deleting}
        title={t.deleteTitle}
        message={t.deleteMessage(p.name)}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setDeleting(false)}
        onConfirm={confirmDelete}
      />
      <ConfirmDialog
        open={inUse}
        title={t.inUseTitle}
        message={t.inUseMessage}
        confirmLabel={t.deactivate}
        loading={update.isPending}
        onCancel={() => setInUse(false)}
        onConfirm={deactivate}
      />
    </>
  );
}

function SuppliersOfPart({ partId }: { partId: string }) {
  const t = es.parts;
  const rows = useSupplierParts();
  const suppliers = useSuppliers();
  const mine = (rows.data ?? []).filter((r) => r.partId === partId);
  const supplierOf = (id: string) => suppliers.data?.find((s) => s.id === id);
  return (
    <Card>
      <h2 className="mb-4 font-display text-section">{t.suppliersTitle}</h2>
      {rows.isPending || suppliers.isPending ? null : mine.length === 0 ? (
        <p className="text-muted">{t.suppliersEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {mine.map((r) => (
            <li
              key={r.supplierId}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-border p-3"
            >
              <Link
                to={supplierPath(r.supplierId)}
                className="min-h-touch min-w-0 flex-1 content-center font-medium text-primary underline-offset-4 hover:underline"
              >
                {supplierOf(r.supplierId)?.name ?? ''}
              </Link>
              <span className="text-sm text-muted">
                {t.supplierCode}: {r.supplierPartCode ?? '—'}
              </span>
              <span className="text-sm">
                {t.listPrice}: {r.listPrice === null ? '—' : formatUsd(r.listPrice)}
                {r.listPriceOn ? ` (${formatDate(r.listPriceOn)})` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
