import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  ConfirmDialog,
  EditIcon,
  EmptyState,
  ErrorState,
  PlusIcon,
  Table,
  TableSkeleton,
  Tabs,
  TrashIcon,
  useToast,
  type TableColumn,
} from '@/components/ui';
import type { MaintenanceType, VehicleModelWithStats } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import {
  useCatalog,
  useCreateCatalogItem,
  useDeleteCatalogItem,
  useUpdateCatalogItem,
} from './api';
import { CATALOGS, catalogBySlug, type CatalogConfig } from './catalog-config';
import { CatalogFormModal } from './CatalogFormModal';
import { SuggestedPartsModal } from './SuggestedPartsModal';

/**
 * Catálogos: vehicle models, part categories, units and maintenance types, one tab each (the tab
 * is in the URL, ?pestana=). Reading needs data.read; adding, editing, deleting and deactivating
 * need catalogs.manage. Suggested parts of a maintenance type come in phase E.
 */
export function CatalogsPage() {
  const t = es.catalogs;
  const [params, setParams] = useSearchParams();
  const active = catalogBySlug(params.get('pestana'));

  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <Tabs
        label={t.tabsLabel}
        value={active.slug}
        onChange={(slug) =>
          setParams(slug === CATALOGS[0]?.slug ? {} : { pestana: slug }, { replace: true })
        }
        items={CATALOGS.map((config) => ({
          id: config.slug,
          label: t.tabs[config.name],
          content: <CatalogPanel config={config} />,
        }))}
      />
    </>
  );
}

type AnyRow = { id: string } & Record<string, unknown>;

function CatalogPanel({ config }: { config: CatalogConfig }) {
  const t = es.catalogs;
  const list = useCatalog(config.name);
  const create = useCreateCatalogItem(config.name);
  const update = useUpdateCatalogItem(config.name);
  const remove = useDeleteCatalogItem(config.name);
  const canManage = useCan('catalogs.manage');
  const toast = useToast();
  const [editing, setEditing] = useState<AnyRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<AnyRow | null>(null);
  const [suggesting, setSuggesting] = useState<MaintenanceType | null>(null);
  const singular = t.singular[config.name];
  const labelOf = (row: AnyRow) => config.label(row as never);

  if (list.isPending) return <TableSkeleton rows={4} />;
  if (list.isError) return <ErrorState onRetry={() => list.refetch()} />;
  const rows = list.data as unknown as AnyRow[];

  const columns = columnsFor(config);
  const addButton = canManage ? (
    <Button icon={<PlusIcon />} onClick={() => setEditing('new')}>
      {t.addNamed(singular)}
    </Button>
  ) : undefined;

  function toggleActive(row: AnyRow) {
    const type = row as unknown as MaintenanceType;
    const next = !type.isActive;
    update.mutate(
      { id: type.id, input: { isActive: next } as never },
      {
        onSuccess: () =>
          toast.show(next ? t.activated(type.name) : t.deactivated(type.name), 'success'),
        onError: (error) => toast.show(errorMessage(error), 'error'),
      },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {addButton && rows.length > 0 && <div className="flex justify-end">{addButton}</div>}
      <Table
        caption={t.tabs[config.name]}
        columns={columns}
        rows={rows}
        getRowKey={(r) => r.id}
        empty={
          <EmptyState title={t.emptyTitle} description={t.emptyDescription} action={addButton} />
        }
        actions={
          canManage
            ? (row) => (
                <>
                  {config.name === 'maintenanceTypes' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={es.catalogs.suggested.buttonNamed(labelOf(row))}
                      onClick={() => setSuggesting(row as unknown as MaintenanceType)}
                    >
                      {es.catalogs.suggested.button}
                    </Button>
                  )}
                  {config.name === 'maintenanceTypes' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={update.isPending}
                      aria-label={
                        (row as unknown as MaintenanceType).isActive
                          ? t.deactivateNamed(labelOf(row))
                          : t.activateNamed(labelOf(row))
                      }
                      onClick={() => toggleActive(row)}
                    >
                      {(row as unknown as MaintenanceType).isActive
                        ? es.users.deactivate
                        : es.users.activate}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<EditIcon />}
                    aria-label={t.editNamed(labelOf(row))}
                    onClick={() => setEditing(row)}
                  />
                  <Button
                    size="sm"
                    variant="danger-ghost"
                    icon={<TrashIcon />}
                    aria-label={t.deleteNamed(labelOf(row))}
                    onClick={() => setDeleting(row)}
                  />
                </>
              )
            : undefined
        }
      />

      <CatalogFormModal
        open={editing !== null}
        title={
          editing === 'new' || editing === null
            ? t.addNamed(singular)
            : t.editNamed(labelOf(editing))
        }
        config={config}
        initial={config.toForm(editing === 'new' || editing === null ? null : (editing as never))}
        submitLabel={editing === 'new' ? es.common.create : es.common.saveChanges}
        onClose={() => setEditing(null)}
        onSubmit={async (values) => {
          if (editing === 'new' || editing === null) {
            const input =
              config.name === 'maintenanceTypes' ? { ...values, isActive: true } : values;
            await create.mutateAsync(input as never);
            toast.show(t.created(config.label(input as never)), 'success');
          } else {
            await update.mutateAsync({ id: editing.id, input: values as never });
            toast.show(t.saved, 'success');
          }
        }}
      />
      <SuggestedPartsModal type={suggesting} onClose={() => setSuggesting(null)} />
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? t.deleteTitle(labelOf(deleting)) : ''}
        message={t.deleteMessage}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const name = labelOf(deleting);
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null);
              toast.show(t.deleted(name), 'success');
            },
            onError: (error) => {
              setDeleting(null);
              toast.show(errorMessage(error), 'error');
            },
          });
        }}
      />
    </div>
  );
}

function columnsFor(config: CatalogConfig): TableColumn<AnyRow>[] {
  const f = es.catalogs.fields;
  const str = (row: AnyRow, key: string) => {
    const value = row[key];
    return typeof value === 'string' ? value : '';
  };
  switch (config.name) {
    case 'vehicleModels':
      return [
        { key: 'brand', header: f.brand, primary: true, render: (r) => str(r, 'brand') },
        { key: 'model', header: f.model, render: (r) => str(r, 'model') },
        {
          key: 'vehicleCount',
          header: f.vehicleCount,
          align: 'right',
          render: (r) => (r as unknown as VehicleModelWithStats).vehicleCount,
        },
        {
          key: 'partCount',
          header: f.partCount,
          align: 'right',
          hideOnMobile: true,
          render: (r) => (r as unknown as VehicleModelWithStats).partCount,
        },
      ];
    case 'partCategories':
      return [{ key: 'name', header: f.name, primary: true, render: (r) => str(r, 'name') }];
    case 'units':
      return [
        { key: 'name', header: f.name, primary: true, render: (r) => str(r, 'name') },
        { key: 'code', header: f.code, render: (r) => str(r, 'code') },
      ];
    case 'maintenanceTypes':
      return [
        { key: 'name', header: f.name, primary: true, render: (r) => str(r, 'name') },
        {
          key: 'frequency',
          header: f.frequencyMonths,
          render: (r) => {
            const months = (r as unknown as MaintenanceType).frequencyMonths;
            return months === null ? es.catalogs.noFrequency : es.catalogs.everyMonths(months);
          },
        },
        {
          key: 'status',
          header: f.status,
          render: (r) =>
            (r as unknown as MaintenanceType).isActive ? (
              <Badge tone="primary">{es.catalogs.active}</Badge>
            ) : (
              <Badge tone="neutral">{es.catalogs.inactive}</Badge>
            ),
        },
      ];
  }
}
