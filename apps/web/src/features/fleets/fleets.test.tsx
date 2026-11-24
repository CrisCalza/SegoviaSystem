import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { FleetsPage } from './FleetsPage';
import { fleetFormSchema } from './schemas';

describe('fleetFormSchema', () => {
  it('requires name and owner and trims values', () => {
    const empty = fleetFormSchema.safeParse({ name: '  ', ownerName: '', description: '' });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues.map((i) => i.path[0])).toEqual(['name', 'ownerName']);

    const ok = fleetFormSchema.parse({
      name: ' Flota 3 ',
      ownerName: ' Dueño ',
      description: '  ',
    });
    expect(ok).toEqual({ name: 'Flota 3', ownerName: 'Dueño', description: null });
  });

  it('limits lengths', () => {
    const r = fleetFormSchema.safeParse({ name: 'x'.repeat(61), ownerName: 'D', description: '' });
    expect(r.error?.issues[0]?.message).toBe('Máximo 60 caracteres');
  });
});

describe('FleetsPage', () => {
  it('shows the summary row, the up-to-date bar and a dashed "Nueva flota" card', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FleetsPage />);
    const summary = await screen.findByRole('region', { name: 'Resumen de todas las flotas' });
    await waitFor(() => expect(within(summary).getByText('25')).toBeInTheDocument());
    const figure = (label: string) =>
      within(summary).getByText(label).closest('div')?.querySelector('p:last-child')?.textContent;
    expect(figure('Mantenimientos vencidos')).toBe('2');
    expect(figure('Próximos en 15 días')).toBe('3');

    const [first] = await screen.findAllByRole('article');
    const bar = await within(first!).findByRole('progressbar', { name: 'Vehículos al día' });
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    expect(within(first!).getByText(/\d+ al día y \d+ con aviso/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Agrega otra flota/ }));
    expect(await screen.findByRole('dialog', { name: 'Nueva flota' })).toBeInTheDocument();
  });

  it('shows one card per fleet with owner and real vehicle count', async () => {
    renderWithProviders(<FleetsPage />);
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText('Flota 1')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('19 vehículos')).toBeInTheDocument();
    expect(within(cards[1]!).getByText('6 vehículos')).toBeInTheDocument();
    expect(within(cards[0]!).getByRole('link')).toHaveAttribute(
      'href',
      '/flotas/fleet-1/vehiculos',
    );
  });

  it('creates a fleet with the modal form, validating required fields', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FleetsPage />);
    await screen.findAllByRole('article');

    await user.click(screen.getByRole('button', { name: 'Nueva flota' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nueva flota' });
    await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
    expect(await within(dialog).findAllByText('Este campo es obligatorio')).toHaveLength(2);
    expect(within(dialog).getByLabelText(/Nombre/)).toHaveAttribute('aria-invalid', 'true');

    await user.type(within(dialog).getByLabelText(/Nombre/), 'Flota 3');
    await user.type(within(dialog).getByLabelText(/Dueño/), 'Dueño de ejemplo');
    await user.click(within(dialog).getByRole('button', { name: 'Crear' }));

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
    expect(screen.getByText('Flota "Flota 3" creada')).toBeInTheDocument();
    expect(screen.getByText('0 vehículos')).toBeInTheDocument();
  });

  it('edits a fleet', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FleetsPage />);
    await screen.findAllByRole('article');

    await user.click(screen.getByRole('button', { name: 'Editar Flota 2' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar flota' });
    const owner = within(dialog).getByLabelText(/Dueño/);
    expect(owner).toHaveValue('Logística Demo Dos, S.A. de C.V.');
    await user.clear(owner);
    await user.type(owner, 'Nuevo dueño');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Nuevo dueño')).toBeInTheDocument();
  });

  it('explains that a fleet with vehicles cannot be deleted', async () => {
    const user = userEvent.setup();
    const { services } = renderWithProviders(<FleetsPage />);
    await screen.findAllByRole('article');

    await user.click(screen.getByRole('button', { name: 'Eliminar Flota 2' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'No se puede eliminar esta flota',
    });
    expect(dialog).toHaveTextContent('Flota 2 todavía tiene 6 vehículos');
    await user.click(within(dialog).getByRole('button', { name: 'Entendido' }));
    expect(await services.fleets.getById('fleet-2')).not.toBeNull();
  });

  it('deletes an empty fleet after confirming', async () => {
    const user = userEvent.setup();
    const { services } = testServices();
    const empty = await services.fleets.create({
      name: 'Flota vacía',
      ownerName: 'D',
      description: null,
    });
    renderWithProviders(<FleetsPage />, { services });
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));

    await user.click(screen.getByRole('button', { name: 'Eliminar Flota vacía' }));
    const dialog = await screen.findByRole('alertdialog', { name: '¿Eliminar Flota vacía?' });
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
    expect(await services.fleets.getById(empty.id)).toBeNull();
  });

  it('shows an error state with retry when loading fails', async () => {
    const { services } = testServices();
    let fail = true;
    const original = services.fleets.listWithStats.bind(services.fleets);
    services.fleets.listWithStats = async () => {
      if (fail) throw new Error('boom');
      return original();
    };
    const user = userEvent.setup();
    renderWithProviders(<FleetsPage />, { services });

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar la información');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findAllByRole('article')).toHaveLength(2);
  });
});
