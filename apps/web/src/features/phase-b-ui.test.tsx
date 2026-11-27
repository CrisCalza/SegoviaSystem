import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { todayIso } from '@/lib/calendar';
import { renderWithProviders } from '@/test/render';
import { NewPartPage } from './parts/NewPartPage';
import { PartDetailPage } from './parts/PartDetailPage';
import { PartsPage } from './parts/PartsPage';
import { SupplierDetailPage } from './suppliers/SupplierDetailPage';
import { SuppliersPage } from './suppliers/SuppliersPage';

/** Phase B screens: Repuestos (catalog), Proveedores and process 8 (Trasladar vendedor). */

const servicesAs = (email = 'admin@demo.segovia') =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

describe('Repuestos (catalog)', () => {
  it('lists the catalog and filters by text and category, kept in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<PartsPage />, {
      services: servicesAs(),
      path: '/repuestos',
      route: '/repuestos',
    });
    const table = await screen.findByRole('table', { name: 'Catálogo de repuestos' });
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(30);
    await user.type(screen.getByLabelText('Buscar'), 'FIL-ACE');
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(5));
    expect(router.state.location.search).toContain('q=FIL-ACE');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'pcat-3');
    expect(await screen.findByText('Sin resultados')).toBeInTheDocument();
  });

  it('refuses a duplicate internal code with a clear message', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NewPartPage />, {
      services: servicesAs(),
      path: '/repuestos/nuevo',
      route: '/repuestos/nuevo',
    });
    await user.type(await screen.findByLabelText(/Código interno/), 'fil-ace-001');
    await user.type(screen.getByLabelText(/^Nombre/), 'Otro filtro');
    await user.selectOptions(screen.getByLabelText(/Categoría/), 'pcat-1');
    await user.selectOptions(screen.getByLabelText(/Unidad/), 'unit-unidad');
    await user.click(screen.getByRole('button', { name: 'Crear' }));
    expect(
      await screen.findByText('Ya existe un repuesto con el código FIL-ACE-001'),
    ).toBeInTheDocument();
  });

  it('the part page shows its compatible models and the suppliers that sell it', async () => {
    renderWithProviders(<PartDetailPage />, {
      services: servicesAs(),
      path: '/repuestos/:partId',
      route: '/repuestos/part-001',
    });
    expect(
      await screen.findByRole('heading', { name: 'Filtro de aceite Isuzu' }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText('Isuzu NPR')).length).toBeGreaterThan(0);
    expect(
      await screen.findByRole('link', { name: 'Repuestos Ejemplo, S.A. de C.V.' }),
    ).toBeInTheDocument();
  });
});

describe('Proveedores (process 8)', () => {
  it('lists suppliers with their branch count', async () => {
    renderWithProviders(<SuppliersPage />, {
      services: servicesAs(),
      path: '/proveedores',
      route: '/proveedores',
    });
    const table = await screen.findByRole('table', { name: 'Proveedores' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getAllByText('2 sucursales').length).toBe(3);
  });

  it('moving a salesperson closes the previous branch the day before and keeps the history', async () => {
    const user = userEvent.setup();
    const { services } = renderWithProviders(<SupplierDetailPage />, {
      services: servicesAs('jefatura@demo.segovia'),
      path: '/proveedores/:supplierId',
      route: '/proveedores/sup-1?pestana=vendedores',
    });
    await user.click(
      (await screen.findAllByRole('button', { name: 'Trasladar a Bruno Ejemplo Castro' }))[0]!,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Trasladar a Bruno Ejemplo Castro' });
    await user.selectOptions(within(dialog).getByLabelText(/Sucursal nueva/), 'branch-1-1');
    await user.click(within(dialog).getByRole('button', { name: 'Trasladar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const history = await services.suppliers.listAssignments('sp-2');
    expect(history[0]).toMatchObject({
      branchId: 'branch-1-1',
      assignedFrom: todayIso(),
      assignedTo: null,
    });
    expect(history[1]?.assignedTo).not.toBeNull();
  });

  it('refuses moving a salesperson to the branch they are already in', async () => {
    const services = servicesAs('jefatura@demo.segovia');
    await expect(
      services.suppliers.moveSalesperson('sp-2', 'branch-1-2', todayIso()),
    ).rejects.toMatchObject({ code: 'already_in_branch' });
  });
});
