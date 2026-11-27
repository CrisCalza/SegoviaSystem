import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { partPath } from '@/app/paths';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PlusIcon,
  Select,
  Switch,
  Table,
  TrashIcon,
  useToast,
  type TableColumn,
} from '@/components/ui';
import type { Salesperson, SupplierBranch, SupplierPart } from '@/domain';
import { useParts } from '@/features/parts/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { todayIso } from '@/lib/calendar';
import { errorMessage } from '@/lib/error-message';
import { formatDate, formatUsd } from '@/lib/format';
import {
  useCreateSalesperson,
  useMoveSalesperson,
  useRemoveSupplierPart,
  useSalespeople,
  useSalespersonAssignments,
  useSaveBranch,
  useSetSupplierPart,
  useSupplierBranches,
  useSupplierParts,
  useUpdateSalesperson,
} from './api';
import {
  branchSchema,
  moveSchema,
  salespersonSchema,
  supplierPartSchema,
  toBranchFormInput,
  type BranchFormInput,
  type BranchFormValues,
  type MoveFormInput,
  type MoveFormValues,
  type SalespersonFormInput,
  type SalespersonFormValues,
  type SupplierPartFormInput,
  type SupplierPartFormValues,
} from './schemas';

const t = es.suppliers;

function RootError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

// Branches ---------------------------------------------------------------------

export function BranchesTab({ supplierId }: { supplierId: string }) {
  const branches = useSupplierBranches();
  const canManage = useCan('suppliers.manage');
  const [editing, setEditing] = useState<SupplierBranch | 'new' | null>(null);
  const rows = (branches.data ?? []).filter((b) => b.supplierId === supplierId);
  const columns: TableColumn<SupplierBranch>[] = [
    { key: 'name', header: t.fields.name, primary: true, render: (b) => b.name },
    { key: 'address', header: t.fields.address, render: (b) => b.address ?? '—' },
    { key: 'phone', header: t.fields.phone, hideOnMobile: true, render: (b) => b.phone ?? '—' },
    {
      key: 'status',
      header: t.columns.status,
      render: (b) =>
        b.isActive ? (
          <Badge tone="primary">{t.active}</Badge>
        ) : (
          <Badge tone="neutral">{t.inactive}</Badge>
        ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: es.common.actions,
            render: (b: SupplierBranch) => (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditing(b)}
                aria-label={t.branches.edit(b.name)}
              >
                {es.common.edit}
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div>
          <Button icon={<PlusIcon />} onClick={() => setEditing('new')}>
            {t.branches.add}
          </Button>
        </div>
      )}
      {branches.isPending ? null : rows.length === 0 ? (
        <EmptyState title={t.branches.empty} />
      ) : (
        <Table caption={t.branches.caption} columns={columns} rows={rows} getRowKey={(b) => b.id} />
      )}
      <BranchModal
        supplierId={supplierId}
        branch={editing === 'new' ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function BranchModal({
  supplierId,
  branch,
  open,
  onClose,
}: {
  supplierId: string;
  branch: SupplierBranch | null;
  open: boolean;
  onClose: () => void;
}) {
  const save = useSaveBranch();
  const toast = useToast();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BranchFormInput, unknown, BranchFormValues>({
    resolver: zodResolver(branchSchema),
    values: toBranchFormInput(branch),
  });
  const submit = handleSubmit(async (values) => {
    try {
      if (branch) await save.mutateAsync({ id: branch.id, input: values });
      else await save.mutateAsync({ id: null, input: { ...values, supplierId } });
      toast.show(t.branches.saved, 'success');
      reset();
      onClose();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={branch ? t.branches.editTitle : t.branches.addTitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {es.common.cancel}
          </Button>
          <Button type="submit" form="branch-form" loading={isSubmitting}>
            {es.common.save}
          </Button>
        </>
      }
    >
      <form id="branch-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Input label={t.fields.name} required error={errors.name?.message} {...register('name')} />
        <Input label={t.fields.address} error={errors.address?.message} {...register('address')} />
        <Input
          label={t.fields.phone}
          type="tel"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <Switch label={t.fields.isActive} checked={field.value} onChange={field.onChange} />
          )}
        />
        <RootError message={errors.root?.message} />
      </form>
    </Modal>
  );
}

// Salespeople ------------------------------------------------------------------

interface SalespersonRow extends Salesperson {
  branchId: string | null;
  since: string | null;
}

export function SalespeopleTab({ supplierId }: { supplierId: string }) {
  const people = useSalespeople();
  const assignments = useSalespersonAssignments();
  const branches = useSupplierBranches();
  const update = useUpdateSalesperson();
  const canManage = useCan('suppliers.manage');
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<SalespersonRow | null>(null);
  const [history, setHistory] = useState<SalespersonRow | null>(null);
  const [deactivating, setDeactivating] = useState<SalespersonRow | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const supplierBranches = (branches.data ?? []).filter((b) => b.supplierId === supplierId);
  const branchIds = new Set(supplierBranches.map((b) => b.id));
  const branchName = (id: string | null) =>
    branches.data?.find((b) => b.id === id)?.name ?? t.salespeople.noBranch;

  // A salesperson belongs to this supplier when any assignment (current or past) is in one of
  // its branches; the current branch is the assignment without an end.
  const rows: SalespersonRow[] = (people.data ?? [])
    .map((p) => {
      const mine = (assignments.data ?? []).filter((a) => a.salespersonId === p.id);
      const current = mine.find((a) => a.assignedTo === null);
      const here = mine.some((a) => branchIds.has(a.branchId));
      return here
        ? { ...p, branchId: current?.branchId ?? null, since: current?.assignedFrom ?? null }
        : null;
    })
    .filter((r): r is SalespersonRow => r !== null)
    .filter((r) => showInactive || r.isActive);

  const columns: TableColumn<SalespersonRow>[] = [
    {
      key: 'name',
      header: t.salespeople.name,
      primary: true,
      render: (p) => (
        <span className="inline-flex items-center gap-2">
          {p.fullName}
          {!p.isActive && <Badge tone="neutral">{t.salespeople.inactive}</Badge>}
        </span>
      ),
    },
    { key: 'branch', header: t.salespeople.branch, render: (p) => branchName(p.branchId) },
    {
      key: 'since',
      header: t.salespeople.since,
      hideOnMobile: true,
      render: (p) => (p.since ? formatDate(p.since) : '—'),
    },
    {
      key: 'actions',
      header: es.common.actions,
      render: (p) => (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setHistory(p)}
            aria-label={t.salespeople.historyOf(p.fullName)}
          >
            {t.salespeople.history}
          </Button>
          {canManage && p.isActive && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setMoving(p)}
                aria-label={t.salespeople.moveNamed(p.fullName)}
              >
                {t.salespeople.move}
              </Button>
              <Button
                variant="danger-ghost"
                size="sm"
                onClick={() => setDeactivating(p)}
                aria-label={t.salespeople.deactivateNamed(p.fullName)}
              >
                {t.salespeople.deactivate}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {canManage && (
          <Button
            icon={<PlusIcon />}
            onClick={() => setAdding(true)}
            disabled={supplierBranches.length === 0}
          >
            {t.salespeople.add}
          </Button>
        )}
        <Switch
          label={t.salespeople.showInactive}
          checked={showInactive}
          onChange={setShowInactive}
        />
      </div>
      {people.isPending || assignments.isPending ? null : rows.length === 0 ? (
        <EmptyState title={t.salespeople.empty} />
      ) : (
        <Table
          caption={t.salespeople.caption}
          columns={columns}
          rows={rows}
          getRowKey={(p) => p.id}
        />
      )}
      <NewSalespersonModal
        open={adding}
        branches={supplierBranches}
        onClose={() => setAdding(false)}
      />
      <MoveModal
        salesperson={moving}
        branches={(branches.data ?? []).filter((b) => b.isActive)}
        onClose={() => setMoving(null)}
      />
      <HistoryModal
        salesperson={history}
        onClose={() => setHistory(null)}
        branchName={branchName}
      />
      <ConfirmDialog
        open={deactivating !== null}
        title={t.salespeople.deactivateTitle}
        message={deactivating ? t.salespeople.deactivateMessage(deactivating.fullName) : ''}
        confirmLabel={t.salespeople.deactivate}
        destructive
        loading={update.isPending}
        onCancel={() => setDeactivating(null)}
        onConfirm={() =>
          deactivating &&
          update.mutate(
            { id: deactivating.id, input: { isActive: false } },
            {
              onSuccess: () => {
                toast.show(t.salespeople.deactivated(deactivating.fullName), 'success');
                setDeactivating(null);
              },
              onError: (error) => {
                toast.show(errorMessage(error), 'error');
                setDeactivating(null);
              },
            },
          )
        }
      />
    </div>
  );
}

function NewSalespersonModal({
  open,
  branches,
  onClose,
}: {
  open: boolean;
  branches: SupplierBranch[];
  onClose: () => void;
}) {
  const create = useCreateSalesperson();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SalespersonFormInput, unknown, SalespersonFormValues>({
    resolver: zodResolver(salespersonSchema),
    defaultValues: { fullName: '', phone: '', email: '', branchId: '', assignedFrom: todayIso() },
  });
  const submit = handleSubmit(async (values) => {
    try {
      const created = await create.mutateAsync(values);
      toast.show(t.salespeople.created(created.fullName), 'success');
      reset({ fullName: '', phone: '', email: '', branchId: '', assignedFrom: todayIso() });
      onClose();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.salespeople.addTitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {es.common.cancel}
          </Button>
          <Button type="submit" form="salesperson-form" loading={isSubmitting}>
            {es.common.create}
          </Button>
        </>
      }
    >
      <form
        id="salesperson-form"
        noValidate
        onSubmit={submit}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Input
          label={t.salespeople.name}
          required
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <Input
          label={t.fields.phone}
          type="tel"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Input
          label={t.fields.email}
          type="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Select
          label={t.salespeople.startBranch}
          required
          placeholder={es.vehicles.select}
          options={branches.filter((b) => b.isActive).map((b) => ({ value: b.id, label: b.name }))}
          error={errors.branchId?.message}
          {...register('branchId')}
        />
        <Input
          label={t.salespeople.startDate}
          type="date"
          required
          error={errors.assignedFrom?.message}
          {...register('assignedFrom')}
        />
        <div className="sm:col-span-2">
          <RootError message={errors.root?.message} />
        </div>
      </form>
    </Modal>
  );
}

function MoveModal({
  salesperson,
  branches,
  onClose,
}: {
  salesperson: SalespersonRow | null;
  branches: SupplierBranch[];
  onClose: () => void;
}) {
  const move = useMoveSalesperson();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MoveFormInput, unknown, MoveFormValues>({
    resolver: zodResolver(moveSchema),
    values: { branchId: '', assignedFrom: todayIso() },
  });
  const submit = handleSubmit(async (values) => {
    if (!salesperson) return;
    try {
      await move.mutateAsync({ salespersonId: salesperson.id, ...values });
      toast.show(t.salespeople.moved(salesperson.fullName), 'success');
      onClose();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });
  return (
    <Modal
      open={salesperson !== null}
      onClose={onClose}
      title={salesperson ? t.salespeople.moveTitle(salesperson.fullName) : ''}
      description={t.salespeople.moveHint}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {es.common.cancel}
          </Button>
          <Button type="submit" form="move-form" loading={isSubmitting}>
            {t.salespeople.move}
          </Button>
        </>
      }
    >
      <form id="move-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Select
          label={t.salespeople.newBranch}
          required
          placeholder={es.vehicles.select}
          options={branches
            .filter((b) => b.id !== salesperson?.branchId)
            .map((b) => ({ value: b.id, label: b.name }))}
          error={errors.branchId?.message}
          {...register('branchId')}
        />
        <Input
          label={t.salespeople.startDate}
          type="date"
          required
          error={errors.assignedFrom?.message}
          {...register('assignedFrom')}
        />
        <RootError message={errors.root?.message} />
      </form>
    </Modal>
  );
}

function HistoryModal({
  salesperson,
  onClose,
  branchName,
}: {
  salesperson: SalespersonRow | null;
  onClose: () => void;
  branchName: (id: string | null) => string;
}) {
  const assignments = useSalespersonAssignments();
  const rows = (assignments.data ?? []).filter((a) => a.salespersonId === salesperson?.id);
  return (
    <Modal
      open={salesperson !== null}
      onClose={onClose}
      title={salesperson ? t.salespeople.historyOf(salesperson.fullName) : ''}
    >
      <ol className="flex flex-col gap-2">
        {rows.map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-center gap-3 rounded-control border border-border p-3"
          >
            <span className="min-w-0 flex-1 font-medium">{branchName(a.branchId)}</span>
            <span className="text-sm text-muted">
              {formatDate(a.assignedFrom)} –{' '}
              {a.assignedTo ? formatDate(a.assignedTo) : t.salespeople.current}
            </span>
          </li>
        ))}
      </ol>
    </Modal>
  );
}

// Parts sold -------------------------------------------------------------------

export function SupplierPartsTab({ supplierId }: { supplierId: string }) {
  const rows = useSupplierParts();
  const parts = useParts();
  const remove = useRemoveSupplierPart();
  const canManage = useCan('suppliers.manage');
  const toast = useToast();
  const [editing, setEditing] = useState<SupplierPart | 'new' | null>(null);
  const partOf = (id: string) => parts.data?.find((p) => p.id === id);
  const mine = (rows.data ?? [])
    .filter((r) => r.supplierId === supplierId)
    .sort((a, b) =>
      (partOf(a.partId)?.internalCode ?? '').localeCompare(partOf(b.partId)?.internalCode ?? ''),
    );
  const columns: TableColumn<SupplierPart>[] = [
    {
      key: 'part',
      header: t.parts.part,
      primary: true,
      render: (r) => (
        <Link
          to={partPath(r.partId)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {partOf(r.partId)?.internalCode} · {partOf(r.partId)?.name}
        </Link>
      ),
    },
    { key: 'code', header: t.parts.code, render: (r) => r.supplierPartCode ?? '—' },
    {
      key: 'price',
      header: t.parts.price,
      render: (r) => (r.listPrice === null ? '—' : formatUsd(r.listPrice)),
    },
    {
      key: 'on',
      header: t.parts.priceOn,
      hideOnMobile: true,
      render: (r) => (r.listPriceOn ? formatDate(r.listPriceOn) : '—'),
    },
    {
      key: 'lead',
      header: t.parts.leadTime,
      hideOnMobile: true,
      render: (r) => r.leadTimeDays ?? '—',
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: es.common.actions,
            render: (r: SupplierPart) => {
              const name = partOf(r.partId)?.name ?? '';
              return (
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditing(r)}
                    aria-label={t.parts.edit(name)}
                  >
                    {es.common.edit}
                  </Button>
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    icon={<TrashIcon />}
                    aria-label={t.parts.remove(name)}
                    onClick={() =>
                      remove.mutate(
                        { supplierId, partId: r.partId },
                        {
                          onSuccess: () => toast.show(t.parts.removed, 'success'),
                          onError: (error) => toast.show(errorMessage(error), 'error'),
                        },
                      )
                    }
                  />
                </div>
              );
            },
          },
        ]
      : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div>
          <Button icon={<PlusIcon />} onClick={() => setEditing('new')}>
            {t.parts.add}
          </Button>
        </div>
      )}
      {rows.isPending || parts.isPending ? null : mine.length === 0 ? (
        <EmptyState title={t.parts.empty} />
      ) : (
        <Table
          caption={t.parts.caption}
          columns={columns}
          rows={mine}
          getRowKey={(r) => r.partId}
        />
      )}
      <SupplierPartModal
        supplierId={supplierId}
        row={editing === 'new' ? null : editing}
        open={editing !== null}
        excluded={new Set(mine.map((r) => r.partId))}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function SupplierPartModal({
  supplierId,
  row,
  open,
  excluded,
  onClose,
}: {
  supplierId: string;
  row: SupplierPart | null;
  open: boolean;
  excluded: Set<string>;
  onClose: () => void;
}) {
  const parts = useParts();
  const set = useSetSupplierPart();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SupplierPartFormInput, unknown, SupplierPartFormValues>({
    resolver: zodResolver(supplierPartSchema),
    values: {
      partId: row?.partId ?? '',
      supplierPartCode: row?.supplierPartCode ?? '',
      listPrice: row?.listPrice === null || row === null ? '' : String(row.listPrice),
      listPriceOn: row?.listPriceOn ?? todayIso(),
      leadTimeDays: row?.leadTimeDays === null || row === null ? '' : String(row.leadTimeDays),
    },
  });
  const submit = handleSubmit(async (values) => {
    try {
      await set.mutateAsync({ supplierId, ...values });
      toast.show(t.parts.saved, 'success');
      onClose();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });
  const options = (parts.data ?? [])
    .filter((p) => p.id === row?.partId || (p.isActive && !excluded.has(p.id)))
    .map((p) => ({ value: p.id, label: `${p.internalCode} · ${p.name}` }));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={row ? t.parts.editTitle : t.parts.addTitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {es.common.cancel}
          </Button>
          <Button type="submit" form="supplier-part-form" loading={isSubmitting}>
            {es.common.save}
          </Button>
        </>
      }
    >
      <form
        id="supplier-part-form"
        noValidate
        onSubmit={submit}
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <Select
            label={t.parts.part}
            required
            disabled={row !== null}
            placeholder={es.vehicles.select}
            options={options}
            error={errors.partId?.message}
            {...register('partId')}
          />
        </div>
        <Input
          label={t.parts.code}
          error={errors.supplierPartCode?.message}
          {...register('supplierPartCode')}
        />
        <Input
          label={t.parts.price}
          inputMode="decimal"
          error={errors.listPrice?.message}
          {...register('listPrice')}
        />
        <Input
          label={t.parts.priceOn}
          type="date"
          error={errors.listPriceOn?.message}
          {...register('listPriceOn')}
        />
        <Input
          label={t.parts.leadTime}
          inputMode="numeric"
          error={errors.leadTimeDays?.message}
          {...register('leadTimeDays')}
        />
        <div className="sm:col-span-2">
          <RootError message={errors.root?.message} />
        </div>
      </form>
    </Modal>
  );
}
