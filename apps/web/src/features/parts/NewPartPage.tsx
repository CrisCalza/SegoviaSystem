import { useNavigate } from 'react-router';
import { PARTS_PATH, partPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Card,
  ErrorState,
  LoadingSkeleton,
  Skeleton,
  useToast,
} from '@/components/ui';
import { useCatalog } from '@/features/catalogs/api';
import { es } from '@/i18n/es';
import { useCreatePart } from './api';
import { PartForm } from './PartForm';

/** /repuestos/nuevo (parts.create). */
export function NewPartPage() {
  const t = es.parts;
  const categories = useCatalog('partCategories');
  const units = useCatalog('units');
  const create = useCreatePart();
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: PARTS_PATH }, { label: t.createTitle }]}
      />
      <PageHeader title={t.createTitle} />
      <Card className="max-w-3xl">
        {categories.isPending || units.isPending ? (
          <LoadingSkeleton>
            <Skeleton className="h-48 w-full" />
          </LoadingSkeleton>
        ) : categories.isError || units.isError ? (
          <ErrorState onRetry={() => void categories.refetch()} />
        ) : (
          <PartForm
            part={null}
            categories={categories.data}
            units={units.data}
            submitLabel={es.common.create}
            onCancel={() => navigate(PARTS_PATH)}
            onSubmit={async (values) => {
              const created = await create.mutateAsync(values);
              toast.show(t.created(created.name), 'success');
              navigate(partPath(created.id));
            }}
          />
        )}
      </Card>
    </>
  );
}
