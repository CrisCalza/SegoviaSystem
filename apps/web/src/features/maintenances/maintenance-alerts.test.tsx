import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Maintenance } from '@/domain';
import { createSeedData, seedVehicles } from '@/data/seed';
import { testServices } from '@/data/mock/test-utils';
import { FleetsPage } from '@/features/fleets/FleetsPage';
import { queryVehicles, type VehicleListQuery } from '@/features/vehicles/vehicle-query';
import { VehiclesPage } from '@/features/vehicles/VehiclesPage';
import { todayIso } from '@/lib/calendar';
import { renderWithProviders } from '@/test/render';
import { countDueByFleet, dueCountsFor, nextMaintenanceByVehicle } from './maintenance-alerts';

let seq = 0;
function scheduled(
  vehicleId: string,
  scheduledOn: string,
  status: Maintenance['status'] = 'scheduled',
): Maintenance {
  seq += 1;
  return {
    id: `m-${seq}`,
    vehicleId,
    seriesId: `s-${seq}`,
    maintenanceTypeId: null,
    title: 'Servicio',
    description: null,
    status,
    scheduledOn,
    recurrence: null,
    notes: null,
    completedOn: null,
    mileageKm: null,
    costUsd: null,
    completionNotes: null,
    createdAt: '',
    updatedAt: '',
  };
}

describe('countDueByFleet', () => {
  const today = '2026-11-23';
  const vehicles = [
    { id: 'a', fleetId: 'f1' },
    { id: 'b', fleetId: 'f1' },
    { id: 'c', fleetId: 'f2' },
  ];

  it('counts overdue and due-within-15-days maintenances per fleet', () => {
    const counts = countDueByFleet(
      vehicles,
      [
        scheduled('a', '2026-11-20'), // overdue
        scheduled('a', '2026-11-23'), // due today → due soon
        scheduled('b', '2026-12-08'), // +15 → due soon
        scheduled('b', '2026-12-09'), // +16 → not counted
        scheduled('c', '2026-01-01', 'completed'), // done → ignored
        scheduled('zzz', '2026-11-01'), // unknown vehicle → ignored
      ],
      today,
    );
    expect(dueCountsFor(counts, 'f1')).toEqual({ overdue: 1, dueSoon: 2 });
    expect(dueCountsFor(counts, 'f2')).toEqual({ overdue: 0, dueSoon: 0 });
  });

  it('matches the seed: fleet 1 with 2 overdue and 3 due soon, fleet 2 up to date', () => {
    const now = new Date();
    const seed = createSeedData(now);
    const counts = countDueByFleet(seedVehicles(seed), seed.maintenances, todayIso(now));
    expect(dueCountsFor(counts, 'fleet-1')).toEqual({ overdue: 2, dueSoon: 3 });
    expect(dueCountsFor(counts, 'fleet-2')).toEqual({ overdue: 0, dueSoon: 0 });
  });

  it('nextMaintenanceByVehicle keeps the earliest scheduled one', () => {
    const next = nextMaintenanceByVehicle([
      scheduled('a', '2026-12-10'),
      scheduled('a', '2026-11-30'),
      scheduled('a', '2026-01-01', 'cancelled'),
    ]);
    expect(next.get('a')?.scheduledOn).toBe('2026-11-30');
    expect(next.has('b')).toBe(false);
  });
});

describe('vehicle list: overdue filter and next maintenance sort', () => {
  const today = '2026-11-23';
  const seed = createSeedData();
  const fleet1 = seedVehicles(seed)
    .filter((v) => v.fleetId === 'fleet-1')
    .slice(0, 4);
  const [v1, v2, v3, v4] = fleet1;
  const nextByVehicle = nextMaintenanceByVehicle([
    scheduled(v1!.id, '2026-11-01'), // overdue
    scheduled(v2!.id, '2026-12-01'),
    scheduled(v3!.id, '2026-11-22'), // overdue
    // v4: none
  ]);
  const base: VehicleListQuery = {
    search: '',
    status: null,
    overdueOnly: false,
    sort: 'internalCode',
    direction: 'asc',
    page: 1,
  };
  const run = (q: Partial<VehicleListQuery>) =>
    queryVehicles(fleet1, { ...base, ...q }, { nextByVehicle, today }).rows.map((v) => v.id);

  it('keeps only vehicles with an overdue maintenance', () => {
    expect(run({ overdueOnly: true })).toEqual([v1!.id, v3!.id]);
    expect(run({ overdueOnly: true, search: v3!.plate })).toEqual([v3!.id]);
  });

  it('sorts by next maintenance with unscheduled vehicles last', () => {
    expect(run({ sort: 'nextMaintenance' })).toEqual([v1!.id, v3!.id, v2!.id, v4!.id]);
    expect(run({ sort: 'nextMaintenance', direction: 'desc' })).toEqual([
      v2!.id,
      v3!.id,
      v1!.id,
      v4!.id,
    ]);
  });
});

describe('alerts in screens', () => {
  it('fleet cards show overdue and due-soon counts', async () => {
    renderWithProviders(<FleetsPage />);
    const [fleet1, fleet2] = await screen.findAllByRole('article');
    const alerts1 = await within(fleet1!).findByRole('group', { name: 'Mantenimientos' });
    expect(alerts1).toHaveTextContent('2 vencidos');
    expect(alerts1).toHaveTextContent('3 próximos (15 días)');
    const alerts2 = within(fleet2!).getByRole('group', { name: 'Mantenimientos' });
    expect(alerts2).toHaveTextContent('0 vencidos');
    expect(alerts2).toHaveTextContent('0 próximos (15 días)');
  });

  it('vehicle list shows the next maintenance and filters overdue ones via the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<VehiclesPage />, {
      path: '/flotas/:fleetId/vehiculos',
      route: '/flotas/fleet-1/vehiculos',
      services: testServices().services,
    });
    const table = await screen.findByRole('table');
    expect(
      within(table).getByRole('columnheader', { name: /Próximo mantenimiento/ }),
    ).toBeInTheDocument();
    expect(within(table).getAllByText('Vencido')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /^Con mantenimiento vencido \d+$/ }));
    expect(router.state.location.search).toContain('vencidos=1');
    await waitFor(() =>
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3),
    );
    expect(
      within(screen.getByRole('table')).getByRole('link', { name: 'F1-002' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('table')).getByRole('link', { name: 'F1-005' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(router.state.location.search).not.toContain('vencidos');
  });
});
