import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import {
  Badge,
  Breadcrumbs,
  ErrorState,
  Pagination,
  ProgressBar,
  Button,
  ConfirmDialog,
  EmptyState,
  GlassPanel,
  Input,
  Modal,
  PlusIcon,
  SearchIcon,
  Select,
  Spinner,
  Switch,
  Table,
  Tabs,
  Textarea,
  TrashIcon,
  useToast,
  VehicleStatusBadge,
  type TableColumn,
} from '@/components/ui';
import {
  VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
  VEHICLE_TYPES,
  VEHICLE_TYPE_LABELS,
} from '@/domain';
import { createSeedData } from '@/data/seed';
import { MaintenanceStatusBadge } from '@/features/maintenances/MaintenanceStatusBadge';
import type { Vehicle } from '@/domain';
import { formatKm } from '@/lib/format';

/** Dev-only style guide (route /diseno). Not included in production builds. */
export default function DesignPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Solo desarrollo</p>
          <h1 className="text-4xl sm:text-5xl">Sistema de diseño</h1>
        </div>
        <Link
          to="/"
          className="inline-flex min-h-touch items-center text-accent underline underline-offset-4"
        >
          Volver al inicio
        </Link>
      </div>

      <div className="flex flex-col gap-12">
        <ColorsSection />
        <TypographySection />
        <ButtonsSection />
        <BadgesSection />
        <FormSection />
        <TableSection />
        <TabsSection />
        <OverlaysSection />
        <FeedbackSection />
        <NavigationSection />
        <MaintenanceSection />
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`s-${title}`}>
      <h2 id={`s-${title}`} className="mb-4 text-2xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

const SWATCHES = [
  ['Fondo', 'bg-bg', '#0A0F1E'],
  ['Texto', 'bg-fg', '#F4F6FB'],
  ['Secundario', 'bg-muted', '#AEB6CC'],
  ['Acento', 'bg-accent', '#6B93FF'],
  ['Éxito', 'bg-success', '#4ADE9A'],
  ['Advertencia', 'bg-warning', '#FFC15A'],
  ['Peligro', 'bg-danger', '#FF7B7B'],
  ['Peligro (texto)', 'bg-danger-text', '#FF9A9A'],
] as const;

function ColorsSection() {
  return (
    <Section title="Colores">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SWATCHES.map(([name, cls, hex]) => (
          <li key={name}>
            <GlassPanel padded={false} className="p-3">
              <div className={`h-14 rounded-control border border-glass-border ${cls}`} />
              <p className="mt-2 text-sm font-medium">{name}</p>
              <p className="text-xs text-muted">{hex}</p>
            </GlassPanel>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function TypographySection() {
  return (
    <Section title="Tipografía">
      <GlassPanel className="flex flex-col gap-3">
        <p className="font-display text-4xl font-medium">Space Grotesk 500 — Títulos</p>
        <p className="font-display text-2xl font-medium">Mantenimiento de vehículos</p>
        <p>Inter — Texto de cuerpo. La flota tiene 3 vehículos disponibles y 1 en taller.</p>
        <p className="text-sm text-muted">Inter — Texto secundario en #AEB6CC.</p>
      </GlassPanel>
    </Section>
  );
}

function ButtonsSection() {
  return (
    <Section title="Botones">
      <GlassPanel className="flex flex-wrap gap-3">
        <Button icon={<PlusIcon />}>Primario</Button>
        <Button variant="secondary">Secundario</Button>
        <Button variant="danger" icon={<TrashIcon />}>
          Peligro
        </Button>
        <Button variant="ghost">Fantasma</Button>
        <Button loading>Guardando</Button>
        <Button disabled>Deshabilitado</Button>
        <Button size="sm" variant="secondary">
          Pequeño (44 px)
        </Button>
      </GlassPanel>
    </Section>
  );
}

function BadgesSection() {
  return (
    <Section title="Etiquetas de estado">
      <GlassPanel className="flex flex-wrap gap-3">
        <VehicleStatusBadge status="available" />
        <VehicleStatusBadge status="in_shop" />
        <Badge tone="warning">Próximo</Badge>
        <Badge tone="danger">Vencido</Badge>
        <VehicleStatusBadge status="out_of_service" />
        <Badge tone="accent">Informativo</Badge>
      </GlassPanel>
    </Section>
  );
}

const vehicleSchema = z.object({
  plate: z.string().trim().min(1, 'La placa es obligatoria'),
  type: z.enum(VEHICLE_TYPES, { error: 'Selecciona un tipo' }),
  status: z.enum(VEHICLE_STATUSES),
  mileageKm: z.coerce.number<string>().int().min(0, 'Debe ser 0 o mayor'),
  notes: z.string().optional(),
});

type VehicleFormValues = z.infer<typeof vehicleSchema>;
type VehicleFormInput = z.input<typeof vehicleSchema>;

function FormSection() {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<VehicleFormInput, unknown, VehicleFormValues>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: { plate: '', status: 'available', mileageKm: '0', notes: '' },
  });

  return (
    <Section title="Formulario (1 columna en móvil, 2 desde tablet)">
      <GlassPanel>
        <form
          noValidate
          onSubmit={handleSubmit((v) => toast.show(`Vehículo ${v.plate} validado`, 'success'))}
          className="grid gap-5 sm:grid-cols-2"
        >
          <Input
            label="Placa"
            required
            placeholder="C-000000"
            error={errors.plate?.message}
            {...register('plate')}
          />
          <Select
            label="Tipo de vehículo"
            required
            placeholder="Selecciona…"
            options={VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_LABELS[t] }))}
            error={errors.type?.message}
            {...register('type')}
          />
          <Select
            label="Estado"
            options={VEHICLE_STATUSES.map((s) => ({ value: s, label: VEHICLE_STATUS_LABELS[s] }))}
            {...register('status')}
          />
          <Input
            label="Kilometraje"
            type="number"
            inputMode="numeric"
            hint="En kilómetros"
            error={errors.mileageKm?.message}
            {...register('mileageKm')}
          />
          <Textarea label="Notas" className="sm:col-span-2" {...register('notes')} />
          <Input label="Campo deshabilitado" disabled defaultValue="No editable" />
          <div className="flex flex-wrap items-end justify-end gap-3 sm:col-span-1">
            <Button type="reset" variant="secondary">
              Limpiar
            </Button>
            <Button type="submit">Validar</Button>
          </div>
        </form>
      </GlassPanel>
    </Section>
  );
}

const sampleVehicles = createSeedData().vehicles;

const vehicleColumns: TableColumn<Vehicle>[] = [
  { key: 'plate', header: 'Placa', primary: true, render: (v) => v.plate },
  { key: 'type', header: 'Tipo', render: (v) => VEHICLE_TYPE_LABELS[v.type] },
  { key: 'brand', header: 'Marca', hideOnMobile: true, render: (v) => v.brand },
  { key: 'km', header: 'Kilometraje', align: 'right', render: (v) => formatKm(v.mileageKm) },
  { key: 'status', header: 'Estado', render: (v) => <VehicleStatusBadge status={v.status} /> },
];

function TableSection() {
  return (
    <Section title="Tabla (tarjetas en móvil)">
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <Input label="Buscar placa" placeholder="C-000…" />
        </div>
        <div className="min-w-0 flex-1 basis-44">
          <Select
            label="Estado"
            placeholder="Todos"
            options={VEHICLE_STATUSES.map((s) => ({ value: s, label: VEHICLE_STATUS_LABELS[s] }))}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Button variant="secondary" icon={<SearchIcon />}>
            Filtrar
          </Button>
          <Button icon={<PlusIcon />}>Nuevo vehículo</Button>
        </div>
      </div>
      <Table
        caption="Vehículos de ejemplo"
        columns={vehicleColumns}
        rows={sampleVehicles}
        getRowKey={(v) => v.id}
        actions={(v) => (
          <Button size="sm" variant="secondary" aria-label={`Editar ${v.plate}`}>
            Editar
          </Button>
        )}
      />
    </Section>
  );
}

function TabsSection() {
  const [tab, setTab] = useState('general');
  return (
    <Section title="Pestañas">
      <Tabs
        label="Detalle del vehículo"
        value={tab}
        onChange={setTab}
        items={[
          {
            id: 'general',
            label: 'General',
            content: <GlassPanel>Datos generales del vehículo.</GlassPanel>,
          },
          {
            id: 'parts',
            label: 'Repuestos',
            content: <GlassPanel>Lista de repuestos.</GlassPanel>,
          },
          {
            id: 'maint',
            label: 'Mantenimientos',
            content: <GlassPanel>Historial de mantenimientos.</GlassPanel>,
          },
        ]}
      />
    </Section>
  );
}

function OverlaysSection() {
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <Section title="Ventanas y notificaciones">
      <GlassPanel className="flex flex-wrap gap-3">
        <Button onClick={() => setModalOpen(true)}>Abrir ventana</Button>
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          Confirmar borrado
        </Button>
        <Button variant="secondary" onClick={() => toast.show('Cambios guardados', 'success')}>
          Notificación de éxito
        </Button>
        <Button variant="secondary" onClick={() => toast.show('No se pudo guardar', 'error')}>
          Notificación de error
        </Button>
        <Button variant="secondary" onClick={() => toast.show('Sincronizando datos', 'info')}>
          Notificación informativa
        </Button>
      </GlassPanel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nuevo mantenimiento"
        description="Ocupa toda la pantalla en móvil."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => setModalOpen(false)}>Guardar</Button>
          </>
        }
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Título" />
          <Input label="Fecha programada" type="date" />
          <Textarea label="Descripción" className="sm:col-span-2" />
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="¿Eliminar vehículo?"
        message="Se eliminarán también sus repuestos y mantenimientos. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          toast.show('Vehículo eliminado', 'success');
        }}
      />
    </Section>
  );
}

function FeedbackSection() {
  return (
    <Section title="Estados vacíos y carga">
      <div className="grid gap-4 sm:grid-cols-2">
        <EmptyState
          title="Sin repuestos"
          description="Este vehículo aún no tiene repuestos registrados."
          action={<Button icon={<PlusIcon />}>Agregar repuesto</Button>}
        />
        <GlassPanel className="flex flex-wrap items-center justify-center gap-6">
          <Spinner size={20} />
          <Spinner size={32} />
          <span className="text-accent">
            <Spinner size={44} />
          </span>
        </GlassPanel>
        <ErrorState onRetry={() => undefined} />
        <GlassPanel className="flex flex-col justify-center gap-6">
          <ProgressBar value={0.35} label="Subiendo archivo" />
          <ProgressBar value={1} label="Completado" />
        </GlassPanel>
      </div>
    </Section>
  );
}

function NavigationSection() {
  const [page, setPage] = useState(1);
  return (
    <Section title="Migas de pan y paginación">
      <GlassPanel className="flex flex-col gap-4">
        <Breadcrumbs
          label="Ruta de navegación"
          items={[
            { label: 'Flotas', to: '/diseno' },
            { label: 'Flota 1', to: '/diseno' },
            { label: 'C-100137' },
          ]}
        />
        <Pagination page={page} pageCount={2} total={19} pageSize={10} onPageChange={setPage} />
      </GlassPanel>
    </Section>
  );
}

function MaintenanceSection() {
  const [on, setOn] = useState(false);
  return (
    <Section title="Mantenimientos e interruptor">
      <GlassPanel className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <MaintenanceStatusBadge state="overdue" />
          <MaintenanceStatusBadge state="due_soon" />
          <MaintenanceStatusBadge state="upcoming" />
          <MaintenanceStatusBadge state="completed" />
          <MaintenanceStatusBadge state="cancelled" />
        </div>
        <Switch label="Ver historial" checked={on} onChange={setOn} />
      </GlassPanel>
    </Section>
  );
}
