import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Logo } from '@/components/layout/Logo';
import { PageHeader } from '@/components/layout/PageHeader';
import { z } from 'zod';
import {
  Badge,
  Breadcrumbs,
  DueBadge,
  FormSection,
  TruckIcon,
  ErrorState,
  Pagination,
  ProgressBar,
  Button,
  ConfirmDialog,
  EmptyState,
  Card,
  Input,
  Modal,
  PlusIcon,
  SearchIcon,
  Select,
  LoadingSkeleton,
  Skeleton,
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
import { createSeedData, seedVehicles } from '@/data/seed';
import { MaintenanceStatusBadge } from '@/features/maintenances/MaintenanceStatusBadge';
import type { Vehicle } from '@/domain';
import { formatKm } from '@/lib/format';
import { MotionSection } from './MotionSection';
import { V2Section } from './V2Section';

/** Dev-only style guide (route /diseno). Not included in production builds. */
export default function DesignPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Solo desarrollo</p>
          <h1 className="text-page">Sistema de diseño</h1>
        </div>
        <Link
          to="/"
          className="inline-flex min-h-touch items-center text-primary underline underline-offset-4"
        >
          Volver al inicio
        </Link>
      </div>

      <div className="flex flex-col gap-12">
        <LogoSection />
        <V2Section />
        <MotionSection />
        <ColorsSection />
        <TypographySection />
        <ButtonsSection />
        <BadgesSection />
        <PageHeaderSection />
        <FormDemoSection />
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
      <h2 id={`s-${title}`} className="mb-4 text-section">
        {title}
      </h2>
      {children}
    </section>
  );
}

const SWATCHES = [
  ['Fondo de tarjetas y campos', 'bg-bg', '#FFFFFF'],
  ['Fondo de la app', 'bg-canvas', '#F7F8FA'],
  ['Superficie suave', 'bg-surface', '#F5F6F8'],
  ['Bordes', 'bg-border', '#E3E6EC'],
  ['Borde de campos', 'bg-control-border', '#7C8494'],
  ['Texto', 'bg-fg', '#111111'],
  ['Texto secundario', 'bg-muted', '#4B5563'],
  ['Azul', 'bg-primary', '#1E3A8A'],
  ['Azul (hover)', 'bg-primary-hover', '#172E6E'],
  ['Azul (tinte)', 'bg-primary-tint', '#E8EDFB'],
  ['Azul (fila)', 'bg-primary-wash', '#F4F7FD'],
  ['Rojo', 'bg-danger', '#C8102E'],
  ['Rojo (hover)', 'bg-danger-hover', '#A60D26'],
  ['Rojo (tinte)', 'bg-danger-tint', '#FDECEF'],
  ['Rojo oscuro (texto)', 'bg-danger-strong', '#8F0B21'],
  ['Gris (tinte)', 'bg-neutral-tint', '#EEF0F3'],
] as const;

function LogoSection() {
  return (
    <Section title="Logo">
      <Card className="flex flex-wrap items-end gap-8">
        <figure className="flex flex-col items-center gap-2">
          <Logo size="sidebar" />
          <figcaption className="text-sm text-muted">Barra lateral (160 px de ancho)</figcaption>
        </figure>
        <figure className="flex flex-col items-center gap-2">
          <Logo size="bar" />
          <figcaption className="text-sm text-muted">Barra móvil (36 px de alto)</figcaption>
        </figure>
        <p className="max-w-xs text-sm text-muted">
          Solo sobre fondo blanco, sin deformar ni recolorear y con margen libre alrededor.
        </p>
      </Card>
    </Section>
  );
}

function PageHeaderSection() {
  return (
    <Section title="Encabezado de página">
      <Card>
        <PageHeader
          title="Flotas"
          description="Descripción corta de la pantalla."
          actions={<Button icon={<PlusIcon />}>Acción principal</Button>}
        />
        <ul className="flex max-w-xs flex-col gap-1" aria-label="Ejemplo de menú">
          <li className="flex min-h-touch items-center gap-3 rounded-control bg-primary-tint px-3 font-medium text-primary shadow-[inset_3px_0_0_var(--color-danger)]">
            <TruckIcon /> Elemento activo del menú
          </li>
          <li className="flex min-h-touch items-center gap-3 rounded-control px-3 font-medium">
            <span className="text-primary">
              <TruckIcon />
            </span>
            Elemento normal
          </li>
        </ul>
      </Card>
    </Section>
  );
}

function ColorsSection() {
  return (
    <Section title="Colores">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SWATCHES.map(([name, cls, hex]) => (
          <li key={name}>
            <Card padded={false} className="p-3">
              <div className={`h-14 rounded-control border border-border ${cls}`} />
              <p className="mt-2 text-sm font-medium">{name}</p>
              <p className="text-xs text-muted">{hex}</p>
            </Card>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function TypographySection() {
  return (
    <Section title="Tipografía">
      <Card className="flex flex-col gap-3">
        <p className="font-display text-page font-semibold">Título de página — 32 px</p>
        <p className="font-display text-section font-semibold">Sección — 22 px</p>
        <p>Inter 16 px — Texto de cuerpo. La flota tiene 3 vehículos disponibles y 1 en taller.</p>
        <p className="text-sm text-muted">Inter 14 px — Texto secundario en #4B5563.</p>
        <p>
          <a href="#s-Tipografía" className="text-primary underline underline-offset-4">
            Enlace en azul
          </a>
        </p>
      </Card>
    </Section>
  );
}

function ButtonsSection() {
  return (
    <Section title="Botones">
      <Card className="flex flex-wrap gap-3">
        <Button icon={<PlusIcon />}>Primario</Button>
        <Button variant="secondary">Secundario</Button>
        <Button variant="danger" icon={<TrashIcon />}>
          Peligro
        </Button>
        <Button variant="danger-outline" icon={<TrashIcon />}>
          Peligro con borde
        </Button>
        <Button variant="danger-ghost" icon={<TrashIcon />}>
          Peligro sin borde
        </Button>
        <Button variant="ghost">Fantasma</Button>
        <Button loading>Guardando</Button>
        <Button disabled>Deshabilitado</Button>
        <Button size="sm" variant="secondary">
          Pequeño (44 px)
        </Button>
      </Card>
    </Section>
  );
}

function BadgesSection() {
  return (
    <Section title="Etiquetas de estado">
      <Card className="flex flex-wrap gap-3">
        <VehicleStatusBadge status="available" />
        <VehicleStatusBadge status="in_shop" />
        <VehicleStatusBadge status="out_of_service" />
        <DueBadge dueOn="2999-01-01" today="2998-12-25" />
        <DueBadge dueOn="2000-01-01" today="2000-02-01" />
        <Badge tone="primary">Informativo</Badge>
        <Badge tone="muted">Gris con borde</Badge>
      </Card>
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

function FormDemoSection() {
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
    <Section title="Formulario en secciones (1 columna en móvil, 2 desde tablet)">
      <Card>
        <form
          noValidate
          onSubmit={handleSubmit((v) => toast.show(`Vehículo ${v.plate} validado`, 'success'))}
          className="flex flex-col gap-6"
        >
          <FormSection title="Identificación">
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
          </FormSection>
          <FormSection title="Otros datos">
            <Textarea label="Notas" className="sm:col-span-2" {...register('notes')} />
            <Input label="Campo deshabilitado" disabled defaultValue="No editable" />
          </FormSection>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="reset" variant="secondary">
              Limpiar
            </Button>
            <Button type="submit">Validar</Button>
          </div>
        </form>
      </Card>
    </Section>
  );
}

const sampleVehicles = seedVehicles(createSeedData());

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
            content: <Card>Datos generales del vehículo.</Card>,
          },
          {
            id: 'parts',
            label: 'Repuestos',
            content: <Card>Lista de repuestos.</Card>,
          },
          {
            id: 'maint',
            label: 'Mantenimientos',
            content: <Card>Historial de mantenimientos.</Card>,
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
      <Card className="flex flex-wrap gap-3">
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
      </Card>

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
        <Card>
          {/* Skeletons replace spinners outside buttons; they show after 150 ms of loading. */}
          <LoadingSkeleton label="Cargando ejemplo" className="flex flex-col gap-3">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-24 w-full" />
          </LoadingSkeleton>
        </Card>
        <ErrorState onRetry={() => undefined} />
        <Card className="flex flex-col justify-center gap-6">
          <ProgressBar value={0.35} label="Subiendo archivo" />
          <ProgressBar value={1} label="Completado" />
        </Card>
      </div>
    </Section>
  );
}

function NavigationSection() {
  const [page, setPage] = useState(1);
  return (
    <Section title="Migas de pan y paginación">
      <Card className="flex flex-col gap-4">
        <Breadcrumbs
          label="Ruta de navegación"
          items={[
            { label: 'Flotas', to: '/diseno' },
            { label: 'Flota 1', to: '/diseno' },
            { label: 'C-100137' },
          ]}
        />
        <Pagination page={page} pageCount={2} total={19} pageSize={10} onPageChange={setPage} />
      </Card>
    </Section>
  );
}

function MaintenanceSection() {
  const [on, setOn] = useState(false);
  return (
    <Section title="Mantenimientos e interruptor">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <MaintenanceStatusBadge state="overdue" />
          <MaintenanceStatusBadge state="due_soon" />
          <MaintenanceStatusBadge state="upcoming" />
          <MaintenanceStatusBadge state="completed" />
          <MaintenanceStatusBadge state="cancelled" />
        </div>
        <Switch label="Ver historial" checked={on} onChange={setOn} />
      </Card>
    </Section>
  );
}
