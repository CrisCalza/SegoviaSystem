import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { DataServices } from '@/data';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { VehicleDetailPage } from '@/features/vehicles/VehicleDetailPage';
import { renderWithProviders } from '@/test/render';

const PATH = '/vehiculos/:vehicleId';

function renderParts(query = '', options: { vehicleId?: string; services?: DataServices } = {}) {
  const vehicleId = options.vehicleId ?? 'veh-1-01';
  return renderWithProviders(<VehicleDetailPage />, {
    path: PATH,
    route: `/vehiculos/${vehicleId}?pestana=repuestos${query}`,
    services: options.services ?? testServices().services,
  });
}

function tableNames() {
  const table = screen.getByRole('table');
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent);
}

/** Row action in the desktop table (jsdom also renders the mobile cards). */
async function inTable(action: string, name: string) {
  const table = await screen.findByRole('table');
  return within(table).getByRole('button', { name: `${action} ${name}` });
}

async function addParts(services: DataServices, count: number) {
  for (let i = 1; i <= count; i++) {
    await services.parts.create({
      vehicleId: 'veh-1-01',
      name: `Tornillo ${String(i).padStart(2, '0')}`,
      partNumber: `T-${i}`,
      purchasedFrom: 'Ferretería Demo',
      purchasedOn: null,
      quantity: 1,
      unitCostUsd: 1,
      notes: null,
    });
  }
}

describe('PartsTab', () => {
  it('shows the count in the tab, the total and the table', async () => {
    const { services } = renderParts();
    const tab = await screen.findByRole('tab', { name: 'Repuestos (8)' });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(tableNames()).toHaveLength(8));

    const parts = await services.parts.listByVehicle('veh-1-01');
    const expected =
      parts.reduce((sum, p) => sum + Math.round(p.quantity * (p.unitCostUsd ?? 0) * 100), 0) / 100;
    const total = screen.getByRole('status', { name: 'Total de 8 repuestos' });
    expect(total.textContent?.replace(/[^\d.]/g, '')).toBe(expected.toFixed(2));
    // Mobile cards exist too.
    expect(screen.getByRole('list', { name: /Repuestos del vehículo/ }).children).toHaveLength(8);
  });

  it('shows the empty state for a vehicle without parts', async () => {
    const { services } = testServices();
    const vehicles = await services.vehicles.listAll();
    let emptyId: string | undefined;
    for (const v of vehicles) {
      if ((await services.parts.listByVehicle(v.id)).length === 0) {
        emptyId = v.id;
        break;
      }
    }
    renderParts('', { vehicleId: emptyId!, services });
    expect(await screen.findByText('Este vehículo no tiene repuestos')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Repuestos (0)' })).toBeInTheDocument();
  });

  it('searches, filters by dates and keeps the state in the URL', async () => {
    const user = userEvent.setup();
    const { router, services } = renderParts();
    await waitFor(() => expect(tableNames()).toHaveLength(8));
    const all = await services.parts.listByVehicle('veh-1-01');

    const target = all[0]!;
    await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), target.partNumber!);
    await waitFor(() =>
      expect(tableNames()).toEqual(
        all.filter((p) => p.partNumber === target.partNumber).map((p) => p.name),
      ),
    );
    expect(router.state.location.search).toContain('q=');
    expect(router.state.location.search).toContain('pestana=repuestos');

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => expect(tableNames()).toHaveLength(8));

    const dates = all.map((p) => p.purchasedOn!).sort();
    const from = dates[2]!;
    const to = dates[5]!;
    await user.type(screen.getByLabelText('Desde'), from);
    await user.type(screen.getByLabelText('Hasta'), to);
    const expected = all.filter((p) => p.purchasedOn! >= from && p.purchasedOn! <= to);
    await waitFor(() => expect(tableNames()).toHaveLength(expected.length));
    expect(router.state.location.search).toContain(`desde=${from}`);
    expect(
      screen.getByRole('status', { name: `Total de ${expected.length} repuestos` }),
    ).toBeInTheDocument();
  });

  it('restores search, order and page from the URL, and sorts by header', async () => {
    const user = userEvent.setup();
    const { services } = testServices();
    await addParts(services, 6); // 14 parts in total
    renderParts('&q=tornillo&orden=name&pagina=1', { services });
    await waitFor(() => expect(tableNames()).toHaveLength(6));
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('tornillo');
    expect(tableNames()[0]).toBe('Tornillo 01');

    const header = screen.getByRole('columnheader', { name: /Nombre/ });
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(header).getByRole('button'));
    await waitFor(() => expect(tableNames()[0]).toBe('Tornillo 06'));
  });

  it('paginates 10 rows per page', async () => {
    const user = userEvent.setup();
    const { services } = testServices();
    await addParts(services, 4); // 12 parts
    const { router } = renderParts('', { services });
    await waitFor(() => expect(tableNames()).toHaveLength(10));
    expect(screen.getByText('1–10 de 12')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Siguiente/ }));
    await waitFor(() => expect(tableNames()).toHaveLength(2));
    expect(router.state.location.search).toContain('pagina=2');
    // The total still covers all 12 parts, not only the 2 visible ones.
    expect(screen.getByRole('status', { name: 'Total de 12 repuestos' })).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    const { services } = testServices();
    let fail = true;
    const original = services.parts.listByVehicle.bind(services.parts);
    services.parts.listByVehicle = async (id) => {
      if (fail) throw new Error('boom');
      return original(id);
    };
    const user = userEvent.setup();
    renderParts('', { services });
    expect(await screen.findByText('No se pudo cargar la información')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(tableNames()).toHaveLength(8));
  });
});

describe('PartFormModal', () => {
  const png = () => new File(['png-bytes'], 'foto.png', { type: 'image/png' });
  const pdf = () => new File(['%PDF-1.4'], 'factura.pdf', { type: 'application/pdf' });

  async function openNewPart(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Agregar repuesto' }));
    return screen.findByRole('dialog', { name: 'Agregar repuesto' });
  }

  it('validates required fields, quantity and cost with Spanish messages', async () => {
    const user = userEvent.setup();
    renderParts();
    const dialog = await openNewPart(user);
    expect(within(dialog).getByLabelText(/Cantidad/)).toHaveValue('1');

    await user.clear(within(dialog).getByLabelText(/Cantidad/));
    await user.type(within(dialog).getByLabelText(/Cantidad/), '0');
    await user.type(within(dialog).getByLabelText(/Costo unitario/), '-3');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));

    expect(await within(dialog).findAllByText('Este campo es obligatorio')).toHaveLength(2);
    expect(within(dialog).getByText('La cantidad debe ser mayor que 0')).toBeInTheDocument();
    expect(within(dialog).getByText('El costo debe ser 0 o mayor')).toBeInTheDocument();
  });

  it('creates a part with two attachments of different kinds and shows the live total', async () => {
    const user = userEvent.setup();
    const { services } = renderParts();
    const dialog = await openNewPart(user);

    await user.type(within(dialog).getByLabelText(/^Nombre/), 'Filtro de cabina');
    await user.type(within(dialog).getByLabelText(/Dónde se compró/), 'Repuestos Ejemplo Norte');
    await user.clear(within(dialog).getByLabelText(/Cantidad/));
    await user.type(within(dialog).getByLabelText(/Cantidad/), '2');
    await user.type(within(dialog).getByLabelText(/Costo unitario/), '24.90');
    expect(within(dialog).getByRole('status', { name: 'Total' })).toHaveTextContent('49.80');

    await user.upload(within(dialog).getByTestId('part-files-input'), [pdf(), png()]);
    // PDF defaults to "Factura", image to "Foto"; change the photo to "Otro".
    expect(within(dialog).getByRole('combobox', { name: 'Tipo de factura.pdf' })).toHaveValue(
      'invoice',
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Tipo de foto.png' }),
      'other',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Repuesto "Filtro de cabina" agregado')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const created = (await services.parts.listByVehicle('veh-1-01')).find(
      (p) => p.name === 'Filtro de cabina',
    )!;
    expect(created).toMatchObject({ quantity: 2, unitCostUsd: 24.9, attachmentCount: 2 });
    const kinds = (await services.parts.listAttachments(created.id)).map((a) => [
      a.file.fileName,
      a.kind,
    ]);
    expect(kinds).toEqual([
      ['factura.pdf', 'invoice'],
      ['foto.png', 'other'],
    ]);
    expect(await screen.findByRole('tab', { name: 'Repuestos (9)' })).toBeInTheDocument();
  });

  it('rejects invalid files before saving', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderParts();
    const dialog = await openNewPart(user);
    await user.upload(within(dialog).getByTestId('part-files-input'), [
      new File(['x'], 'animacion.gif', { type: 'image/gif' }),
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'enorme.pdf', { type: 'application/pdf' }),
    ]);
    const alert = within(dialog).getByRole('alert');
    expect(alert).toHaveTextContent('animacion.gif: Tipo de archivo no permitido');
    expect(alert).toHaveTextContent('enorme.pdf: El archivo pesa más de 10 MB.');
    expect(within(dialog).queryByRole('combobox', { name: /Tipo de/ })).toBeNull();
  });

  it('keeps the part when an upload fails and lets the user retry', async () => {
    const user = userEvent.setup();
    const files = testFileStorage();
    const realPut = files.put.bind(files);
    let failNext = true;
    files.put = (file, options) => {
      if (failNext) {
        failNext = false;
        return Promise.reject(new Error('quota'));
      }
      return realPut(file, options);
    };
    const { services } = testServices(files);
    renderParts('', { services });
    const dialog = await openNewPart(user);

    await user.type(within(dialog).getByLabelText(/^Nombre/), 'Batería');
    await user.type(within(dialog).getByLabelText(/Dónde se compró/), 'Baterías de Prueba, S.A.');
    await user.upload(within(dialog).getByTestId('part-files-input'), pdf());
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));

    // Part saved, file failed: the modal stays open in edit mode with a retry button.
    expect(
      await within(dialog).findByText(/El repuesto se guardó, pero un archivo no se pudo guardar/),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar repuesto' })).toBeInTheDocument();
    const saved = (await services.parts.listByVehicle('veh-1-01')).find(
      (p) => p.name === 'Batería',
    );
    expect(saved).toMatchObject({ attachmentCount: 0 });

    await user.click(within(dialog).getByRole('button', { name: 'Reintentar factura.pdf' }));
    await waitFor(async () =>
      expect((await services.parts.listAttachments(saved!.id)).map((a) => a.file.fileName)).toEqual(
        ['factura.pdf'],
      ),
    );
    await waitFor(() => expect(within(dialog).queryByText(/no se pudo guardar/)).toBeNull());
    // Only one part was created (the retry did not create it again).
    expect(
      (await services.parts.listByVehicle('veh-1-01')).filter((p) => p.name === 'Batería'),
    ).toHaveLength(1);
  });

  it('edits a part, changes an attachment kind and deletes an attachment with its file', async () => {
    const user = userEvent.setup();
    const { services, files } = testServices();
    const [first] = await services.parts.listByVehicle('veh-1-01');
    const att = await services.parts.addAttachment(first!.id, pdf(), 'invoice');
    renderParts('', { services });

    await user.click(await inTable('Editar', first!.name));
    const dialog = await screen.findByRole('dialog', { name: 'Editar repuesto' });
    expect(within(dialog).getByLabelText(/^Nombre/)).toHaveValue(first!.name);
    expect(await within(dialog).findByText('factura.pdf')).toBeInTheDocument();

    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Tipo de factura.pdf' }),
      'photo',
    );
    await waitFor(async () =>
      expect((await services.parts.listAttachments(first!.id))[0]?.kind).toBe('photo'),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Eliminar factura.pdf' }));
    const confirm = await screen.findByRole('alertdialog', { name: '¿Eliminar este adjunto?' });
    await user.click(within(confirm).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(within(dialog).queryByText('factura.pdf')).toBeNull());
    expect(await files.get(att.file.id)).toBeNull();

    const notes = within(dialog).getByLabelText('Notas');
    await user.clear(notes);
    await user.type(notes, 'Cambio por garantía');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText(`Repuesto "${first!.name}" actualizado`)).toBeInTheDocument();
    expect((await services.parts.getById(first!.id))?.notes).toBe('Cambio por garantía');
  });

  it('opens an attachment preview with a download link', async () => {
    const user = userEvent.setup();
    const { services } = testServices();
    const [first] = await services.parts.listByVehicle('veh-1-01');
    await services.parts.addAttachment(first!.id, png(), 'photo');
    renderParts('', { services });

    await user.click(await inTable('Editar', first!.name));
    const dialog = await screen.findByRole('dialog', { name: 'Editar repuesto' });
    await user.click(await within(dialog).findByRole('button', { name: 'Ver foto.png' }));
    const preview = await screen.findByRole('dialog', { name: 'foto.png' });
    expect(
      await within(preview).findByRole('img', { name: 'Vista previa de foto.png' }),
    ).toBeInTheDocument();
    expect(within(preview).getByRole('link', { name: 'Descargar' })).toHaveAttribute(
      'download',
      'foto.png',
    );
  });

  it('deletes a part with its attachments and files after confirming', async () => {
    const user = userEvent.setup();
    const { services, files } = testServices();
    const [first] = await services.parts.listByVehicle('veh-1-01');
    const att = await services.parts.addAttachment(first!.id, pdf(), 'invoice');
    renderParts('', { services });

    await user.click(await inTable('Eliminar', first!.name));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('También se borrarán sus 1 adjunto');
    await user.click(within(confirm).getByRole('button', { name: 'Eliminar' }));

    expect(await screen.findByRole('tab', { name: 'Repuestos (7)' })).toBeInTheDocument();
    expect(await services.parts.getById(first!.id)).toBeNull();
    expect(await files.get(att.file.id)).toBeNull();
  });
});
