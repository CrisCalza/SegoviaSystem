import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { PURCHASES_PATH, purchasePath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import { Breadcrumbs, Button, Card, Select, Textarea, useToast } from '@/components/ui';
import { formatPurchaseNumber } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useSupplierParts, useSuppliers } from '@/features/suppliers/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCurrentUser } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useLastPrices, usePurchaseActions } from './api';

const v = es.validation;
const schema = z.object({
  supplierId: z.string().min(1, v.required),
  buyerId: z.string().min(1, v.required),
  vehicleId: z.string().transform((x) => (x === '' ? null : x)),
  notes: z
    .string()
    .trim()
    .max(1000, v.maxLength(1000))
    .transform((x) => (x === '' ? null : x)),
});
type Input = z.input<typeof schema>;
type Values = z.output<typeof schema>;

/**
 * /compras/nueva (purchases.create). The buyer defaults to the employee linked to the signed-in
 * account. From Inventario, ?repuesto=&cantidad= adds the first item with its proposed price.
 */
export function NewPurchasePage() {
  const t = es.purchases;
  const suppliers = useSuppliers();
  const employees = useEmployees();
  const vehicles = useAllVehicles();
  const supplierParts = useSupplierParts();
  const lastPrices = useLastPrices();
  const { data: user } = useCurrentUser();
  const actions = usePurchaseActions();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const partId = params.get('repuesto');
  const quantity = Number(params.get('cantidad') ?? '0');
  const me = employees.data?.find((e) => e.profileId === user?.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Input, unknown, Values>({
    resolver: zodResolver(schema),
    values: { supplierId: '', buyerId: me?.id ?? '', vehicleId: '', notes: '' },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const order = await actions.create.mutateAsync({ ...values, maintenanceId: null });
      if (partId && quantity > 0) {
        const listed = supplierParts.data?.find(
          (p) => p.supplierId === values.supplierId && p.partId === partId,
        )?.listPrice;
        const last = lastPrices.data?.find((p) => p.partId === partId)?.unitPrice;
        await actions.addItem.mutateAsync({
          purchaseOrderId: order.id,
          partId,
          quantity,
          unitPrice: listed ?? last ?? 0,
        });
      }
      toast.show(t.created(formatPurchaseNumber(order.number)), 'success');
      navigate(purchasePath(order.id));
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: PURCHASES_PATH }, { label: t.createTitle }]}
      />
      <PageHeader title={t.createTitle} />
      <Card className="max-w-3xl">
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <p className="text-sm text-muted">{es.common.requiredHint}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select
              label={t.fields.supplier}
              required
              placeholder={es.vehicles.select}
              options={(suppliers.data ?? [])
                .filter((s) => s.isActive)
                .map((s) => ({ value: s.id, label: s.name }))}
              error={errors.supplierId?.message}
              {...register('supplierId')}
            />
            <Select
              label={t.fields.buyer}
              required
              placeholder={es.vehicles.select}
              options={(employees.data ?? [])
                .filter((e) => e.isActive)
                .map((e) => ({ value: e.id, label: e.fullName }))}
              error={errors.buyerId?.message}
              {...register('buyerId')}
            />
            <Select
              label={t.fields.vehicle}
              placeholder={t.fields.noVehicle}
              options={(vehicles.data ?? []).map((x) => ({
                value: x.id,
                label: `${x.internalCode} · ${x.plate}`,
              }))}
              {...register('vehicleId')}
            />
          </div>
          <Textarea
            label={t.fields.notes}
            rows={2}
            error={errors.notes?.message}
            {...register('notes')}
          />
          {errors.root?.message && (
            <p role="alert" className="text-sm text-danger">
              {errors.root.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
            <Button
              variant="secondary"
              onClick={() => navigate(PURCHASES_PATH)}
              disabled={isSubmitting}
            >
              {es.common.cancel}
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {es.common.create}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
