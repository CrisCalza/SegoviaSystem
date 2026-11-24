import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { DataServices } from '@/data';
import { testServices } from '@/data/mock/test-utils';
import { VehicleDetailPage } from '@/features/vehicles/VehicleDetailPage';
import { addDays, todayIso } from '@/lib/calendar';
import { formatDate } from '@/lib/format';
import { renderWithProviders } from '@/test/render';
import { addMonths } from './dates';
import { createCompleteSchema, scheduleSchema, toScheduleFormInput } from './schemas';

const today = todayIso();

function renderTab(vehicleId: string, extra = '', services?: DataServices) {
  return renderWithProviders(<VehicleDetailPage />, {
    path: '/vehiculos/:vehicleId',
    route: `/vehiculos/${vehicleId}?pestana=mantenimientos${extra}`,
    services: services ?? testServices().services,
  });
}

/** Rows of the first (open) table; jsdom renders table and mobile cards. */
async function openRows() {
  const [table] = await screen.findAllByRole('table');
  return within(table!).getAllByRole('row').slice(1);
}

describe('maintenance schemas', () => {
  it('requires title and date; repeat is "none" or 1–24 months', () => {
    const base = toScheduleFormInput(null);
    expect(base.repeat).toBe('3'); // default
    const empty = scheduleSchema.safeParse(base);
    expect(empty.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['title', 'Este campo es obligatorio'],
      ['scheduledOn', 'Este campo es obligatorio'],
    ]);
    const ok = scheduleSchema.parse({
      ...base,
      title: ' Cambio de aceite ',
      scheduledOn: '2026-12-01',
    });
    expect(ok).toMatchObject({
      title: 'Cambio de aceite',
      repeat: { unit: 'months', every: 3 },
      notes: null,
    });
    expect(
      scheduleSchema.parse({ ...base, title: 'x', scheduledOn: '2026-12-01', repeat: 'none' })
        .repeat,
    ).toBeNull();
    for (const bad of ['0', '25', '2.5', 'abc']) {
      expect(
        scheduleSchema.safeParse({ ...base, title: 'x', scheduledOn: '2026-12-01', repeat: bad })
          .error?.issues[0]?.message,
      ).toBe('La repetición debe estar entre 1 y 24 meses');
    }
  });

  it('validates the completion form: no future date, integer mileage, cost ≥ 0', () => {
    const schema = createCompleteSchema('2026-11-23');
    const base = { completedOn: '2026-11-23', mileageKm: '', costUsd: '', completionNotes: '' };
    expect(schema.parse(base)).toEqual({
      completedOn: '2026-11-23',
      mileageKm: null,
      costUsd: null,
      completionNotes: null,
    });
    expect(schema.parse({ ...base, mileageKm: '123456', costUsd: '99,5' })).toMatchObject({
      mileageKm: 123456,
      costUsd: 99.5,
    });
    const msg = (input: Partial<typeof base>) =>
      schema.safeParse({ ...base, ...input }).error?.issues[0]?.message;
    expect(msg({ completedOn: '2026-11-24' })).toBe('La fecha realizada no puede ser futura');
    expect(msg({ completedOn: '' })).toBe('Este campo es obligatorio');
    expect(msg({ mileageKm: '12.5' })).toBe('El kilometraje debe ser un número entero de 0 o más');
    expect(msg({ costUsd: '-1' })).toBe('El costo debe ser 0 o mayor');
  });
});

describe('MaintenancesTab', () => {
  it('shows the overdue count in the tab and highlights overdue rows in red', async () => {
    renderTab('veh-1-02');
    expect(await screen.findByRole('tab', { name: 'Mantenimientos, 1 vencido' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const [row] = await openRows();
    expect(within(row!).getByText('Vencido')).toBeInTheDocument();
    expect(row!.className).toContain('bg-danger');
    expect(row).toHaveTextContent('Venció hace 9 días');
  });

  it('labels due-soon (red outline) and later (blue) maintenances as Próximo', async () => {
    renderTab('veh-1-01'); // due in 3 days
    const [soon] = await openRows();
    const soonBadge = within(soon!).getByText('Próximo').closest('span')?.className;
    expect(soonBadge).toContain('border-danger');
    expect(soonBadge).toContain('text-danger');
    expect(soon!.className).toContain('--color-danger'); // red bar on the left
    expect(soon!.className).not.toContain('bg-danger-tint'); // only overdue rows are tinted

    const { services } = testServices();
    renderTab('veh-2-01', '', services); // more than 15 days ahead
    await waitFor(async () => {
      const tables = screen.getAllByRole('table');
      const later = within(tables.at(-1)!).getAllByRole('row')[1]!;
      expect(within(later).getByText('Próximo').closest('span')?.className).toContain(
        'text-primary',
      );
      expect(later.className).not.toContain('--color-danger');
    });
    expect(screen.getAllByRole('tab', { name: 'Mantenimientos' }).length).toBeGreaterThan(0); // no badge
  });

  it('"Ver historial" shows done and cancelled ones and is kept in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderTab('veh-1-04');
    await openRows();
    expect(screen.queryByText('Cancelado')).toBeNull();
    await user.click(screen.getByRole('switch', { name: 'Ver historial' }));
    expect(router.state.location.search).toContain('historial=1');
    const history = await screen.findByRole('table', { name: /^Historial/ });
    expect(within(history).getAllByText('Hecho').length).toBeGreaterThan(0);
    expect(within(history).getByText('Cancelado')).toBeInTheDocument();
    // History rows can only be deleted.
    expect(within(history).queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(within(history).queryByRole('button', { name: /^Marcar como hecho/ })).toBeNull();
    expect(within(history).getAllByRole('button', { name: /^Eliminar/ }).length).toBeGreaterThan(0);
  });

  it('schedules a maintenance with validation and default repeat of 3 months', async () => {
    const user = userEvent.setup();
    const { services } = renderTab('veh-2-02');
    await openRows();
    await user.click(screen.getByRole('button', { name: 'Programar mantenimiento' }));
    const dialog = await screen.findByRole('dialog', { name: 'Programar mantenimiento' });
    expect(within(dialog).getByLabelText('Repetir')).toHaveValue('3');
    await user.click(within(dialog).getByRole('button', { name: 'Programar mantenimiento' }));
    expect(await within(dialog).findAllByText('Este campo es obligatorio')).toHaveLength(2);

    const date = addDays(today, 30);
    await user.type(within(dialog).getByLabelText(/^Título/), 'Cambio de aceite y filtros');
    await user.type(within(dialog).getByLabelText(/Fecha programada/), date);
    await user.selectOptions(within(dialog).getByLabelText('Repetir'), 'none');
    await user.click(within(dialog).getByRole('button', { name: 'Programar mantenimiento' }));

    expect(
      await screen.findByText(`Mantenimiento programado para el ${formatDate(date)}`),
    ).toBeInTheDocument();
    const created = (await services.maintenances.listByVehicle('veh-2-02')).find(
      (m) => m.title === 'Cambio de aceite y filtros',
    );
    expect(created).toMatchObject({ scheduledOn: date, recurrence: null, status: 'scheduled' });
  });

  it('marks a repeating maintenance as done: next occurrence and odometer update', async () => {
    const user = userEvent.setup();
    const { services } = renderTab('veh-1-02');
    const vehicle = (await services.vehicles.getById('veh-1-02'))!;
    const [row] = await openRows();
    await user.click(within(row!).getByRole('button', { name: /^Marcar como hecho/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Marcar como hecho' });
    expect(within(dialog).getByLabelText(/Fecha realizada/)).toHaveValue(today);
    const nextDate = formatDate(addMonths(today, 3));
    expect(within(dialog).getByRole('status')).toHaveTextContent(nextDate);

    await user.type(within(dialog).getByLabelText(/Kilometraje/), String(vehicle.mileageKm + 500));
    await user.type(within(dialog).getByLabelText(/Costo/), '135.75');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como hecho' }));

    expect(
      await screen.findByText(`Se programó el siguiente para ${nextDate}`),
    ).toBeInTheDocument();
    expect(screen.getByText(/Odómetro actualizado de/)).toBeInTheDocument();
    expect((await services.vehicles.getById('veh-1-02'))?.mileageKm).toBe(vehicle.mileageKm + 500);
    // The overdue badge disappears: the new one is 3 months ahead.
    expect(await screen.findByRole('tab', { name: 'Mantenimientos' })).toBeInTheDocument();
    const open = (await services.maintenances.listByVehicle('veh-1-02')).filter(
      (m) => m.status === 'scheduled',
    );
    expect(open.map((m) => m.scheduledOn)).toEqual([addMonths(today, 3)]);
  });

  it('marks a one-off maintenance as done without creating another', async () => {
    const user = userEvent.setup();
    const { services } = renderTab('veh-1-05'); // "Revisión de frenos", does not repeat
    const [row] = await openRows();
    await user.click(within(row!).getByRole('button', { name: /^Marcar como hecho/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Marcar como hecho' });
    expect(within(dialog).queryByRole('status')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como hecho' }));
    expect(await screen.findByText('Mantenimiento marcado como hecho')).toBeInTheDocument();
    expect(screen.queryByText(/Se programó el siguiente/)).toBeNull();
    expect(
      (await services.maintenances.listByVehicle('veh-1-05')).filter(
        (m) => m.status === 'scheduled',
      ),
    ).toEqual([]);
  });

  it('edits only scheduled ones, cancels (ending the series) and deletes with confirmation', async () => {
    const user = userEvent.setup();
    const { services } = renderTab('veh-1-03');
    const [row] = await openRows();
    const original = (await services.maintenances.listScheduled()).find(
      (m) => m.vehicleId === 'veh-1-03',
    )!;

    await user.click(within(row!).getByRole('button', { name: `Editar ${original.title}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar mantenimiento' });
    const title = within(dialog).getByLabelText(/^Título/);
    await user.clear(title);
    await user.type(title, 'Servicio mayor');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Mantenimiento actualizado')).toBeInTheDocument();

    const [edited] = await openRows();
    await user.click(within(edited!).getByRole('button', { name: 'Cancelar Servicio mayor' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('no se programará el siguiente');
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar mantenimiento' }));
    expect(await screen.findByText('No hay mantenimientos programados')).toBeInTheDocument();
    const series = (await services.maintenances.listByVehicle('veh-1-03')).filter(
      (m) => m.seriesId === original.seriesId,
    );
    expect(series.filter((m) => m.status === 'scheduled')).toEqual([]);
    expect(series.find((m) => m.id === original.id)?.status).toBe('cancelled');

    // Delete it from the history.
    await user.click(screen.getByRole('switch', { name: 'Ver historial' }));
    const history = await screen.findByRole('table', { name: /^Historial/ });
    await user.click(within(history).getByRole('button', { name: 'Eliminar Servicio mayor' }));
    const del = await screen.findByRole('alertdialog');
    await user.click(within(del).getByRole('button', { name: 'Eliminar' }));
    await waitFor(async () => expect(await services.maintenances.getById(original.id)).toBeNull());
  });

  it('shows an error state with retry', async () => {
    const { services } = testServices();
    let fail = true;
    const original = services.maintenances.listByVehicle.bind(services.maintenances);
    services.maintenances.listByVehicle = async (id) => {
      if (fail) throw new Error('boom');
      return original(id);
    };
    const user = userEvent.setup();
    renderTab('veh-1-01', '', services);
    expect(await screen.findByText('No se pudo cargar la información')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await openRows()).toHaveLength(1);
  });
});
