import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { FleetsPage } from './fleets/FleetsPage';
import { InventoryPage } from './purchases/InventoryPages';
import { VehicleDetailPage } from './vehicles/VehicleDetailPage';
import { WorkOrdersPage } from './workshop/WorkOrdersPages';

/** VEH-11 (Ficha → Compatibles) and the /flotas panel with its destinations (GEN-07). */

const servicesAs = (email = 'admin@demo.segovia') =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

/** Body rows of the desktop table (jsdom renders the mobile cards too). */
async function tableRows(name: string | RegExp) {
  const table = await screen.findByRole('table', { name });
  return within(table).getAllByRole('row').length - 1;
}

/** The figure of a dashboard card that is a link, once its count-up has finished. */
async function figureOf(link: HTMLElement): Promise<number> {
  let value = Number.NaN;
  await waitFor(() => {
    const match = /(\d+)\s*Ver/.exec(link.textContent ?? '');
    expect(match).not.toBeNull();
    value = Number(match?.[1]);
  });
  return value;
}

describe('Panel de flotas (GEN-07)', () => {
  it('the two linked figures match their filtered lists exactly', async () => {
    const services = servicesAs();
    const panel = renderWithProviders(<FleetsPage />, {
      services,
      path: '/flotas',
      route: '/flotas',
    });
    const belowLink = await screen.findByRole('link', { name: /Repuestos bajo el mínimo/ });
    const ordersLink = await screen.findByRole('link', { name: /Órdenes de trabajo abiertas/ });
    expect(belowLink).toHaveAttribute('href', '/inventario?bajo=1');
    expect(ordersLink).toHaveAttribute('href', '/ordenes-de-trabajo?estado=activas');
    // Sample data: 6 parts below the minimum and 2 active work orders (open + in progress).
    await waitFor(() => expect(belowLink).toHaveTextContent(/Repuestos bajo el mínimo\s*6/));
    const below = await figureOf(belowLink);
    const orders = await figureOf(ordersLink);
    expect(below).toBe(6);
    // Six equal cards, only the last two are links.
    expect(screen.getAllByTestId('stat-card')).toHaveLength(6);
    panel.unmount();

    const inventory = renderWithProviders(<InventoryPage />, {
      services,
      path: '/inventario',
      route: '/inventario?bajo=1',
    });
    expect(await tableRows('Existencias')).toBe(below);
    inventory.unmount();

    renderWithProviders(<WorkOrdersPage />, {
      services,
      path: '/ordenes-de-trabajo',
      route: '/ordenes-de-trabajo?estado=activas',
    });
    expect(await tableRows(/^Órdenes de trabajo/)).toBe(orders);
  });

  it('Inventario: each part below the minimum shows the suggested quantity and buys it', async () => {
    renderWithProviders(<InventoryPage />, {
      services: servicesAs(),
      path: '/inventario',
      route: '/inventario?bajo=1',
    });
    const table = await screen.findByRole('table', { name: 'Existencias' });
    const row = within(table).getByRole('row', { name: /FIL-ACE-004/ });
    // Filtro de aceite Toyota: stock 3, minimum 4 → suggested 1.
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(expect.arrayContaining(['3', '4', '1']));
    expect(
      within(row).getByRole('link', { name: 'Crear orden de compra de Filtro de aceite Toyota' }),
    ).toHaveAttribute('href', '/compras/nueva?repuesto=part-004&cantidad=1');
  });
});

describe('Ficha → Compatibles (VEH-11)', () => {
  it('lists the model parts with stock state, the model note, and filters in the URL', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VehicleDetailPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/vehiculos/:vehicleId',
      route: '/vehiculos/veh-1-01?pestana=compatibles',
    });
    expect(
      await screen.findByRole('heading', { name: 'Repuestos compatibles' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Repuestos compatibles' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText(/La compatibilidad se define por modelo: aplica/)).toBeVisible();
    const all = await tableRows(/Repuestos compatibles con/);
    expect(all).toBeGreaterThanOrEqual(12);
    expect(all).toBeLessThanOrEqual(20);
    // The Operario adds (parts.edit) but does not remove (parts.delete).
    expect(screen.getAllByRole('button', { name: 'Agregar repuestos compatibles' }).length).toBe(1);
    expect(screen.queryByRole('button', { name: /^Quitar .* de compatibles$/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Solo con existencia/ }));
    const inStock = await tableRows(/Repuestos compatibles con/);
    expect(inStock).toBeLessThan(all);
    expect(screen.getByRole('button', { name: /Solo con existencia/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('the Operario adds parts in batch; the summary warns that the whole model changes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VehicleDetailPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/vehiculos/:vehicleId',
      route: '/vehiculos/veh-1-01?pestana=compatibles',
    });
    const before = await tableRows(/Repuestos compatibles con/);
    await user.click(screen.getByRole('button', { name: 'Agregar repuestos compatibles' }));
    const dialog = await screen.findByRole('dialog', { name: 'Agregar repuestos compatibles' });
    await user.click(within(dialog).getByRole('button', { name: 'Agregar repuestos' }));
    expect(await within(dialog).findByText('Elige al menos un repuesto.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Buscar en el catálogo'), 'cinta');
    await user.click(within(dialog).getByRole('checkbox', { name: /CAR-CIN-001/ }));
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      /Se agregarán 1 repuesto al modelo .*Esto afecta a todos los vehículos de ese modelo/,
    );
    await user.click(within(dialog).getByRole('button', { name: /Usar el año de este vehículo/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Agregar 1 repuesto' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Agregar repuestos compatibles' })).toBeNull(),
    );
    await waitFor(async () =>
      expect(await tableRows(/Repuestos compatibles con/)).toBe(before + 1),
    );
  });

  it('the Jefatura removes a part for the whole model after confirming', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VehicleDetailPage />, {
      services: servicesAs('jefatura@demo.segovia'),
      path: '/vehiculos/:vehicleId',
      route: '/vehiculos/veh-1-01?pestana=compatibles',
    });
    const before = await tableRows(/Repuestos compatibles con/);
    const [remove] = screen.getAllByRole('button', { name: /^Quitar .* de compatibles$/ });
    if (!remove) throw new Error('no remove button');
    await user.click(remove);
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent(/Se quita para todo el modelo/);
    await user.click(within(confirm).getByRole('button', { name: 'Quitar de compatibles' }));
    await waitFor(async () =>
      expect(await tableRows(/Repuestos compatibles con/)).toBe(before - 1),
    );
  });

  it('a model without compatible parts explains it, with the add button', async () => {
    const services = servicesAs();
    for (const c of await services.parts.listAllCompatibility()) {
      if (c.vehicleModelId === 'vmodel-2')
        await services.parts.removeCompatibility(c.partId, 'vmodel-2');
    }
    const vehicle = (await services.vehicles.listAll()).find((v) => v.modelId === 'vmodel-2');
    if (!vehicle) throw new Error('no Isuzu NPR');
    renderWithProviders(<VehicleDetailPage />, {
      services,
      path: '/vehiculos/:vehicleId',
      route: `/vehiculos/${vehicle.id}?pestana=compatibles`,
    });
    expect(
      await screen.findByText(`Todavía no hay repuestos compatibles con Isuzu NPR ${vehicle.year}`),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar repuestos compatibles' })).toBeEnabled();
  });
});
