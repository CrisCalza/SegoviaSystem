import { useState, type ReactNode } from 'react';
import {
  AlertIcon,
  Avatar,
  FilterChip,
  PlateTag,
  StatCard,
  TruckIcon,
  useToast,
} from '@/components/ui';
import { createSeedData, seedVehicles } from '@/data/seed';
import type { FleetWithStats } from '@/domain';
import { FleetCard } from '@/features/fleets/FleetCard';
import { NewFleetTile } from '@/features/fleets/NewFleetTile';
import { CardExpiryBadge } from '@/features/vehicles/CirculationCardPanel';
import { OverdueAlert } from '@/features/vehicles/OverdueAlert';

const seed = createSeedData();

/** The seed always has these records; fail loudly in the style guide if it ever does not. */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Seed data has no ${what}`);
  return value;
}

const sampleVehicle = required(seedVehicles(seed)[0], 'vehicles');
const sampleFleet: FleetWithStats = { ...required(seed.fleets[0], 'fleets'), vehicleCount: 19 };
const sampleOverdue = [
  {
    ...required(
      seed.maintenances.find((m) => m.vehicleId === sampleVehicle.id),
      'maintenances',
    ),
    title: 'Cambio de aceite',
    scheduledOn: '2026-11-10',
    status: 'scheduled' as const,
  },
];

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-lg">{title}</h3>
      {children}
    </div>
  );
}

/** Components added by the v2 redesign. */
export function V2Section() {
  const toast = useToast();
  const [status, setStatus] = useState<string | null>(null);
  const [overdueOnly, setOverdueOnly] = useState(false);

  return (
    <section aria-labelledby="s-v2" className="flex flex-col gap-8">
      <h2 id="s-v2" className="text-section">
        Diseño v2
      </h2>

      <Block title="Resumen (StatCard)">
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <li>
            <StatCard label="Vehículos" value={25} icon={<TruckIcon size={18} />} />
          </li>
          <li>
            <StatCard
              label="Mantenimientos vencidos"
              value={2}
              tone="danger"
              icon={<AlertIcon size={18} />}
            />
          </li>
          <li>
            <StatCard label="Próximos en 15 días" value={3} tone="primary" />
          </li>
          <li>
            <StatCard label="Cargando" value={null} />
          </li>
        </ul>
      </Block>

      <Block title="Tarjeta de flota (toda la tarjeta es un enlace) y tarjeta punteada">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li>
            <FleetCard
              fleet={sampleFleet}
              alerts={{ overdue: 2, dueSoon: 3 }}
              health={{ total: 19, upToDate: 15, withWarning: 4 }}
              onEdit={() => toast.show('Editar flota', 'info')}
              onDelete={() => toast.show('Eliminar flota', 'info')}
            />
          </li>
          <li>
            <FleetCard
              fleet={{ ...sampleFleet, id: 'demo-empty', name: 'Flota nueva', vehicleCount: 0 }}
              alerts={{ overdue: 0, dueSoon: 0 }}
              health={{ total: 0, upToDate: 0, withWarning: 0 }}
              onEdit={() => toast.show('Editar flota', 'info')}
              onDelete={() => toast.show('Eliminar flota', 'info')}
            />
          </li>
          <li>
            <NewFleetTile onClick={() => toast.show('Nueva flota', 'info')} />
          </li>
        </ul>
      </Block>

      <Block title="Chips de filtro con contador">
        <div role="group" aria-label="Filtros de ejemplo" className="flex flex-wrap gap-2">
          <FilterChip
            label="Todos"
            count={19}
            pressed={status === null}
            onClick={() => setStatus(null)}
          />
          <FilterChip
            label="Disponibles"
            count={12}
            pressed={status === 'available'}
            onClick={() => setStatus('available')}
          />
          <FilterChip
            label="En taller"
            count={4}
            pressed={status === 'in_shop'}
            onClick={() => setStatus('in_shop')}
          />
          <FilterChip
            label="Con mantenimiento vencido"
            count={2}
            tone="danger"
            pressed={overdueOnly}
            onClick={() => setOverdueOnly((on) => !on)}
          />
        </div>
      </Block>

      <Block title="Placa y avatar">
        <div className="flex flex-wrap items-center gap-4">
          <PlateTag plate="C-100137" />
          <PlateTag plate="C-100137" size="lg" />
          <Avatar name="Cristian Calzadilla" />
          <Avatar name="Ana" />
        </div>
      </Block>

      <Block title="Vencimiento de la tarjeta de circulación">
        <div className="flex flex-wrap gap-2">
          <CardExpiryBadge expiresOn="2027-06-01" today="2026-11-24" />
          <CardExpiryBadge expiresOn="2026-12-01" today="2026-11-24" />
          <CardExpiryBadge expiresOn="2026-11-24" today="2026-11-24" />
          <CardExpiryBadge expiresOn="2026-11-01" today="2026-11-24" />
        </div>
      </Block>

      <Block title="Aviso de mantenimiento vencido (ficha del vehículo)">
        <OverdueAlert
          vehicle={sampleVehicle}
          overdue={sampleOverdue}
          onMarkDone={() => toast.show('Abriría "Marcar como hecho"', 'info')}
        />
      </Block>
    </section>
  );
}
