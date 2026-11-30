import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeFile, testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { VehicleDetailPage } from './VehicleDetailPage';

const PATH = '/vehiculos/:vehicleId';

function renderDetail(vehicleId = 'veh-1-03', services = testServices().services) {
  return renderWithProviders(<VehicleDetailPage />, {
    path: PATH,
    route: `/vehiculos/${vehicleId}`,
    services,
  });
}

/** "Datos del vehículo" card (read only). */
async function infoCard() {
  return (await screen.findByRole('region', { name: 'Datos del vehículo' })) as HTMLElement;
}

/** Opens "Editar datos" and returns the window with the vehicle form. */
async function dataForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(await infoCard()).getByRole('button', { name: 'Editar datos' }));
  return (await screen.findByRole('dialog', { name: 'Editar datos del vehículo' })) as HTMLElement;
}

describe('VehicleDetailPage', () => {
  it('shows six short tabs (full names as accessible names) and keeps the active tab in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderDetail();
    const card = await infoCard();
    expect(within(card).getByText('F1-003')).toBeInTheDocument();
    expect(within(card).getByText(/^[CP]-/)).toHaveClass('plate');
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
        'Datos',
        'Pilotos',
        expect.stringMatching(/^Mantenimientos/),
        'Compatibles',
        'Órdenes',
        'Historial',
      ]),
    );
    // Shortened labels keep the full name as the accessible name (and as the panel title).
    expect(screen.getByRole('tab', { name: 'Repuestos compatibles' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Órdenes de trabajo' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Historial de repuestos' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Órdenes de trabajo' }));
    expect(router.state.location.search).toBe('?pestana=ordenes');
    expect(
      within(screen.getByRole('tabpanel')).getByRole('heading', { name: 'Órdenes de trabajo' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Pilotos' }));
    expect(router.state.location.search).toBe('?pestana=pilotos');
    await user.click(screen.getByRole('tab', { name: /^Mantenimientos/ }));
    expect(router.state.location.search).toBe('?pestana=mantenimientos');
    expect(
      await within(screen.getByRole('tabpanel')).findByRole('button', {
        name: 'Programar mantenimiento',
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Datos' }));
    expect(router.state.location.search).toBe('');
  });

  it('rejects a duplicate plate and internal code with clear messages', async () => {
    const user = userEvent.setup();
    const { services } = renderDetail();
    const other = (await services.vehicles.getById('veh-1-04'))!;
    const form = await dataForm(user);

    const plate = within(form).getByLabelText(/Placa/);
    await user.clear(plate);
    await user.type(plate, other.plate.toLowerCase());
    const code = within(form).getByLabelText(/Código interno/);
    await user.clear(code);
    await user.type(code, other.internalCode);
    await user.click(within(form).getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await within(form).findByText(`Ya existe un vehículo con la placa ${other.plate}`),
    ).toBeInTheDocument();
    expect(
      within(form).getByText(`Ya existe un vehículo con el código ${other.internalCode}`),
    ).toBeInTheDocument();
    expect((await services.vehicles.getById('veh-1-03'))?.plate).not.toBe(other.plate);
  });

  it('validates the year range and required fields', async () => {
    const user = userEvent.setup();
    renderDetail();
    const form = await dataForm(user);
    const year = within(form).getByLabelText(/Año/);
    await user.clear(year);
    await user.type(year, '1979');
    await user.selectOptions(within(form).getByLabelText(/Marca y modelo/), '');
    await user.click(within(form).getByRole('button', { name: 'Guardar cambios' }));

    expect(await within(form).findByText(/El año debe estar entre 1980 y/)).toBeInTheDocument();
    expect(within(form).getByText('Este campo es obligatorio')).toBeInTheDocument();
  });

  it('saves edits and moves the vehicle to another fleet', async () => {
    const user = userEvent.setup();
    const { services } = renderDetail();
    const form = await dataForm(user);

    await user.selectOptions(within(form).getByLabelText(/Flota/), 'fleet-2');
    const notes = within(form).getByLabelText('Notas');
    await user.type(notes, 'Revisar llantas');
    await user.click(within(form).getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Vehículo movido a Flota 2')).toBeInTheDocument();
    const saved = await services.vehicles.getById('veh-1-03');
    expect(saved).toMatchObject({ fleetId: 'fleet-2', notes: 'Revisar llantas' });
    // Breadcrumb follows the new fleet.
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Flota 2' })).toHaveAttribute(
        'href',
        '/flotas/fleet-2/vehiculos',
      ),
    );
  });

  it('deletes the vehicle after a confirmation that warns about maintenances and files', async () => {
    const user = userEvent.setup();
    const { services, router } = renderDetail('veh-1-01');
    await infoCard();

    await user.click(screen.getByRole('button', { name: 'Eliminar vehículo' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('mantenimientos');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/flotas/fleet-1/vehiculos'));
    expect(await services.vehicles.getById('veh-1-01')).toBeNull();
  });

  it('warns about an overdue maintenance and opens "Marcar como hecho" from the notice', async () => {
    const user = userEvent.setup();
    renderDetail('veh-1-02');
    const notice = await screen.findByText(/^Mantenimiento vencido: /);
    const box = notice.closest('div') as HTMLElement;
    await user.click(within(box).getByRole('button', { name: 'Marcar como hecho' }));
    expect(await screen.findByRole('dialog', { name: 'Marcar como hecho' })).toBeInTheDocument();
  });

  it('shows no overdue notice when nothing is overdue', async () => {
    renderDetail('veh-1-03');
    await infoCard();
    expect(screen.queryByText(/^Mantenimiento vencido: /)).toBeNull();
  });

  it('shows "not found" for an unknown vehicle', async () => {
    renderDetail('nope');
    expect(await screen.findByText('Vehículo no encontrado')).toBeInTheDocument();
  });
});

describe('CirculationCardPanel', () => {
  const panel = () => screen.findByRole('region', { name: 'Tarjeta de circulación' });

  it('rejects invalid types and files over 10 MB before uploading', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { services } = renderDetail();
    const region = await panel();
    const input = screen.getByTestId('card-file-input');

    await user.upload(input, new File(['x'], 'foto.gif', { type: 'image/gif' }));
    expect(await within(region).findByRole('alert')).toHaveTextContent(
      'Tipo de archivo no permitido',
    );

    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'grande.png', {
      type: 'image/png',
    });
    await user.upload(input, big);
    expect(await within(region).findByRole('alert')).toHaveTextContent('más de 10 MB');
    expect((await services.vehicles.getById('veh-1-03'))?.circulationCard).toBeNull();
  });

  it('uploads with a progress bar, previews, replaces and removes the file', async () => {
    const user = userEvent.setup();
    // Slow storage so the progress bar is observable.
    const files = testFileStorage(undefined, 40);
    const { services } = testServices(files);
    renderDetail('veh-1-03', services);
    const region = await panel();
    const input = screen.getByTestId('card-file-input');

    await user.upload(input, new File(['imagen'], 'tarjeta.png', { type: 'image/png' }));
    expect(await within(region).findByRole('progressbar')).toBeInTheDocument();
    expect(
      await within(region).findByRole('img', { name: /Tarjeta de circulación del vehículo/ }),
    ).toBeInTheDocument();
    expect(within(region).getByText('tarjeta.png')).toBeInTheDocument();
    const first = (await services.vehicles.getById('veh-1-03'))!.circulationCard!;

    await user.click(within(region).getByRole('button', { name: 'Reemplazar' }));
    await user.upload(input, new File(['%PDF'], 'tarjeta.pdf', { type: 'application/pdf' }));
    expect(
      await within(region).findByText('tarjeta.pdf', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(within(region).getByRole('link', { name: /Ver PDF/ })).toBeInTheDocument();
    expect(await files.get(first.id)).toBeNull(); // old file deleted

    const second = (await services.vehicles.getById('veh-1-03'))!.circulationCard!;
    await user.click(within(region).getByRole('button', { name: 'Eliminar archivo' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    expect(
      await within(region).findByText('Todavía no se ha subido la tarjeta de circulación.'),
    ).toBeInTheDocument();
    expect(await files.get(second.id)).toBeNull();
  });

  it('keeps the uploaded file after a reload', async () => {
    const files = testFileStorage();
    const { services } = testServices(files);
    await services.vehicles.setCirculationCard('veh-1-03', makeFile('t.webp', 'image/webp', 64));
    renderDetail('veh-1-03', services);
    const region = await panel();
    expect(await within(region).findByText('t.webp')).toBeInTheDocument();
  });
});
