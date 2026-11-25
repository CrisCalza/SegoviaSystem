import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ENTRY_WINDOW_MS } from '@/lib/motion';
import { testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { VehiclesPage } from './VehiclesPage';

const PATH = '/flotas/:fleetId/vehiculos';

function renderList(route = '/flotas/fleet-1/vehiculos') {
  return renderWithProviders(<VehiclesPage />, { path: PATH, route });
}

/**
 * Codes in the visible table (tablet/desktop markup; jsdom renders both views). The code is the
 * row's link (the first cell is the selection checkbox for vehicles.edit).
 */
function tableCodes() {
  const table = screen.getByRole('table');
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('link')[0]!.textContent);
}

describe('VehiclesPage', () => {
  it('shows breadcrumbs, fleet switcher and the first page of 10 vehicles', async () => {
    renderList();
    expect(await screen.findByRole('heading', { level: 1, name: 'Flota 1' })).toBeInTheDocument();

    const crumbs = screen.getByRole('navigation', { name: 'Ruta de navegación' });
    expect(within(crumbs).getByRole('link', { name: 'Flotas' })).toHaveAttribute('href', '/flotas');
    expect(within(crumbs).getByText('Flota 1')).toHaveAttribute('aria-current', 'page');

    await waitFor(() => expect(tableCodes()).toHaveLength(10));
    expect(tableCodes()[0]).toBe('F1-001');
    expect(screen.getByText('1–10 de 19')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    // Mobile card list is rendered too, with the same rows.
    expect(screen.getByRole('list', { name: 'Vehículos de Flota 1' }).children).toHaveLength(10);
  });

  it('paginates with next / previous and keeps the page in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderList();
    await waitFor(() => expect(tableCodes()).toHaveLength(10));

    await user.click(screen.getByRole('button', { name: /Siguiente/ }));
    await waitFor(() => expect(tableCodes()).toHaveLength(9));
    expect(tableCodes()[0]).toBe('F1-011');
    expect(router.state.location.search).toBe('?pagina=2');
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Anterior/ }));
    await waitFor(() => expect(tableCodes()[0]).toBe('F1-001'));
  });

  it('searches by text and resets to page 1', async () => {
    const user = userEvent.setup();
    renderList('/flotas/fleet-1/vehiculos?pagina=2');
    await waitFor(() => expect(tableCodes()).toHaveLength(9));

    await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'f1-01');
    // F1-010 … F1-019
    await waitFor(() => expect(tableCodes()).toHaveLength(10));
    expect(tableCodes().every((code) => code?.startsWith('F1-01'))).toBe(true);
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
  });

  it('filters by status and shows an empty state when nothing matches', async () => {
    const user = userEvent.setup();
    renderList();
    await waitFor(() => expect(tableCodes()).toHaveLength(10));

    const chips = screen.getByRole('group', { name: 'Filtrar vehículos' });
    expect(within(chips).getByRole('button', { name: /^Todos 19$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const outOfService = within(chips).getByRole('button', { name: /^Fuera de servicio \d+$/ });
    await user.click(outOfService);
    expect(outOfService).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      const statuses = within(screen.getByRole('table')).getAllByText('Fuera de servicio');
      expect(statuses.length).toBe(tableCodes().length);
    });

    await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'zzz');
    expect(await screen.findByText('Sin resultados')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0]!);
    await waitFor(() => expect(tableCodes()).toHaveLength(10));
  });

  it('sorts by column header, toggling direction', async () => {
    const user = userEvent.setup();
    renderList();
    await waitFor(() => expect(tableCodes()).toHaveLength(10));

    const codeHeader = screen.getByRole('columnheader', { name: /Código/ });
    expect(codeHeader).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(codeHeader).getByRole('button'));
    await waitFor(() => expect(tableCodes()[0]).toBe('F1-019'));
    expect(codeHeader).toHaveAttribute('aria-sort', 'descending');

    const yearHeader = screen.getByRole('columnheader', { name: /Año/ });
    await user.click(within(yearHeader).getByRole('button'));
    await waitFor(() => expect(yearHeader).toHaveAttribute('aria-sort', 'ascending'));
    const years = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => Number(within(row).getAllByRole('cell')[2]!.textContent));
    expect(years).toEqual([...years].sort((a, b) => a - b));
  });

  it('"Con mantenimiento vencido" chip shows its count and keeps only vehicles with an overdue one', async () => {
    const user = userEvent.setup();
    renderList();
    await waitFor(() => expect(tableCodes()).toHaveLength(10));
    const chip = within(screen.getByRole('group', { name: 'Filtrar vehículos' })).getByRole(
      'button',
      { name: /^Con mantenimiento vencido \d+$/ },
    );
    const count = Number(chip.textContent?.replace(/\D/g, ''));
    expect(count).toBeGreaterThan(0);
    await user.click(chip);
    await waitFor(() => expect(tableCodes()).toHaveLength(count));
    expect(within(screen.getByRole('table')).getAllByText('Vencido')).toHaveLength(count);
  });

  it('switches fleet without going back', async () => {
    const user = userEvent.setup();
    const { router } = renderList();
    await screen.findByRole('heading', { level: 1, name: 'Flota 1' });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Cambiar de flota' }), 'fleet-2');
    expect(await screen.findByRole('heading', { level: 1, name: 'Flota 2' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/flotas/fleet-2/vehiculos');
    await waitFor(() => expect(tableCodes()).toHaveLength(6));
  });

  it('Próximo/Vencido labels come from maintenances, never from the circulation card', async () => {
    const { services } = testServices();
    // Remove every maintenance: the seed still has expired and soon-to-expire cards.
    for (const m of await services.maintenances.listScheduled())
      await services.maintenances.remove(m.id);
    renderWithProviders(<VehiclesPage />, {
      path: PATH,
      route: '/flotas/fleet-1/vehiculos',
      services,
    });
    await waitFor(() => expect(tableCodes()).toHaveLength(10));
    expect(screen.queryByText('Vencido')).toBeNull();
    expect(screen.queryByText('Próximo')).toBeNull();
    expect(within(screen.getByRole('table')).getAllByText('Sin programar')).toHaveLength(10);
  });

  it('shows "not found" for an unknown fleet', async () => {
    renderList('/flotas/nope/vehiculos');
    expect(await screen.findByText('Flota no encontrada')).toBeInTheDocument();
  });

  it('rows rise in staggered when the list first appears, not after a filter change', async () => {
    const user = userEvent.setup();
    renderList();
    await waitFor(() => expect(tableCodes()).toHaveLength(10));
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveClass('animate-enter');
    expect(rows[0]).toHaveStyle({ '--i': '0' });
    expect(rows[9]).toHaveStyle({ '--i': '7' });

    await waitFor(() => expect(rows[0]).not.toHaveClass('animate-enter'), {
      timeout: ENTRY_WINDOW_MS + 1000,
    });
    await user.click(screen.getByRole('button', { name: /^En taller \d+$/ }));
    await waitFor(() => expect(tableCodes().length).toBeLessThan(10));
    for (const row of within(screen.getByRole('table')).getAllByRole('row').slice(1)) {
      expect(row).not.toHaveClass('animate-enter');
    }
  });
});
