import { useNavigate } from 'react-router';
import { SUPPLIERS_PATH, supplierPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import { Breadcrumbs, Card, useToast } from '@/components/ui';
import { es } from '@/i18n/es';
import { useCreateSupplier } from './api';
import { SupplierForm } from './SupplierForm';

/** /proveedores/nuevo (suppliers.manage). */
export function NewSupplierPage() {
  const t = es.suppliers;
  const create = useCreateSupplier();
  const toast = useToast();
  const navigate = useNavigate();
  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: SUPPLIERS_PATH }, { label: t.createTitle }]}
      />
      <PageHeader title={t.createTitle} />
      <Card className="max-w-3xl">
        <SupplierForm
          supplier={null}
          submitLabel={es.common.create}
          onCancel={() => navigate(SUPPLIERS_PATH)}
          onSubmit={async (values) => {
            const created = await create.mutateAsync(values);
            toast.show(t.created(created.name), 'success');
            navigate(supplierPath(created.id));
          }}
        />
      </Card>
    </>
  );
}
