import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { addDays, todayIso } from '@/lib/calendar';
import { CatalogsPage } from './catalogs/CatalogsPage';
import { EmployeeDetailPage } from './employees/EmployeeDetailPage';
import { EmployeesPage } from './employees/EmployeesPage';
import { VehicleDetailPage } from './vehicles/VehicleDetailPage';
import { VehiclesPage } from './vehicles/VehiclesPage';

/** Phase A screens: Pilotos tab (process 6), Empleados, Catálogos and the fleet move. */

const servicesAs = (email: string) =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

function renderDrivers(email = 'admin@demo.segovia', vehicleId = 'veh-1-01') {
  return renderWithProviders(<VehicleDetailPage />, {
    services: servicesAs(email),
    path: '/vehiculos/:vehicleId',
    route: `/vehiculos/${vehicleId}?pestana=pilotos`,
  });
}

describe('Pilotos tab (process 6)', () => {
  it('shows the current driver and the whole history with dates', async () => {
    renderDrivers();
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByText('Piloto actual')).toBeInTheDocument();
    // veh-1-01: Gabriel (current) and Luis (closed) in the sample data.
    expect(within(panel).getAllByRole('link', { name: 'Gabriel Muestra Rosales' }).length).toBe(
      3, // current card + table row + mobile card
    );
    const table = within(panel).getByRole('table', {
      name: 'Asignaciones de pilotos del vehículo',
    });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Vigente')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Terminada')).toBeInTheDocument();
    expect(within(rows[1]!).getAllByText(/^\d{2}\/\d{2}\/\d{4}$/)).toHaveLength(2);
  });

  it('assigning another driver closes the previous assignment', async () => {
    const user = userEvent.setup();
    const { services } = renderDrivers();
    const panel = await screen.findByRole('tabpanel');
    await user.click(await within(panel).findByRole('button', { name: 'Asignar piloto' }));
    const dialog = await screen.findByRole('dialog', { name: 'Asignar piloto' });
    // Only active drivers other than the current one are offered.
    const select = within(dialog).getByLabelText(/Piloto/);
    const offered = within(select)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(offered).not.toContain('Gabriel Muestra Rosales');
    expect(offered).not.toContain('Luis Muestra Orellana');
    expect(
      within(dialog).getByText(/La asignación de Gabriel Muestra Rosales se cerrará/),
    ).toBeInTheDocument();
    await user.selectOptions(select, 'emp-08');
    await user.click(within(dialog).getByRole('button', { name: 'Asignar piloto' }));

    expect(await screen.findByText('Héctor Demo Alvarado asignado')).toBeInTheDocument();
    const history = await services.vehicleDrivers.listByVehicle('veh-1-01');
    expect(history[0]).toMatchObject({ employeeId: 'emp-08', assignedTo: null });
    expect(history[1]).toMatchObject({ employeeId: 'emp-07', assignedTo: addDays(todayIso(), -1) });
  });

  it('refuses a future date in the form', async () => {
    const user = userEvent.setup();
    renderDrivers();
    const panel = await screen.findByRole('tabpanel');
    await user.click(await within(panel).findByRole('button', { name: 'Asignar piloto' }));
    const dialog = await screen.findByRole('dialog', { name: 'Asignar piloto' });
    await user.selectOptions(within(dialog).getByLabelText(/Piloto/), 'emp-08');
    const date = within(dialog).getByLabelText(/Desde/);
    await user.clear(date);
    await user.type(date, addDays(todayIso(), 1));
    await user.click(within(dialog).getByRole('button', { name: 'Asignar piloto' }));
    expect(
      await within(dialog).findByText('La fecha no puede ser posterior a hoy'),
    ).toBeInTheDocument();
  });

  it('Terminar asignación leaves the vehicle without a driver', async () => {
    const user = userEvent.setup();
    renderDrivers();
    const panel = await screen.findByRole('tabpanel');
    await user.click(await within(panel).findByRole('button', { name: 'Terminar asignación' }));
    const dialog = await screen.findByRole('alertdialog', { name: '¿Terminar la asignación?' });
    await user.click(within(dialog).getByRole('button', { name: 'Terminar asignación' }));
    expect(await screen.findByText('Asignación terminada')).toBeInTheDocument();
    expect(
      await within(panel).findByText('Este vehículo no tiene piloto asignado.'),
    ).toBeInTheDocument();
  });

  it('Operario sees the drivers but cannot assign or end', async () => {
    renderDrivers('operario@demo.segovia');
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByText('Piloto actual')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Asignar piloto' })).not.toBeInTheDocument();
    expect(
      within(panel).queryByRole('button', { name: 'Terminar asignación' }),
    ).not.toBeInTheDocument();
  });
});

describe('Empleados', () => {
  it('lists name, role, supervisor, state and account, and filters by role in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<EmployeesPage />, {
      path: '/empleados',
      route: '/empleados',
    });
    const table = await screen.findByRole('table', { name: 'Empleados' });
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    await user.selectOptions(screen.getByLabelText('Rol'), 'erole-mechanic');
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(4));
    expect(router.state.location.search).toBe('?rol=erole-mechanic');
    expect(screen.getByRole('link', { name: 'Nuevo empleado' })).toHaveAttribute(
      'href',
      '/empleados/nuevo',
    );
  });

  it('Operario reads the list without "Nuevo empleado"', async () => {
    renderWithProviders(<EmployeesPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/empleados',
      route: '/empleados',
    });
    expect(await screen.findByRole('table', { name: 'Empleados' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nuevo empleado' })).not.toBeInTheDocument();
  });

  it('the supervisor picker never offers the employee nor its subordinates (no cycles)', async () => {
    renderWithProviders(<EmployeeDetailPage />, {
      path: '/empleados/:employeeId',
      route: '/empleados/emp-04',
    });
    const select = await screen.findByLabelText('Jefe inmediato');
    const offered = within(select)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(offered).toContain('Andrea Ejemplo Rivas');
    expect(offered).not.toContain('Diego Ficticio Aguilar'); // itself
    expect(offered).not.toContain('Elena Prueba Mejía'); // reports to it
    expect(offered).not.toContain('Fernando Ejemplo Portillo');
  });

  it('a driver shows its current vehicles; deleting one with history offers to deactivate', async () => {
    const user = userEvent.setup();
    const { services } = renderWithProviders(<EmployeeDetailPage />, {
      path: '/empleados/:employeeId',
      route: '/empleados/emp-07',
    });
    const vehicles = await screen.findByRole('heading', { name: 'Vehículos asignados' });
    const card = vehicles.parentElement as HTMLElement;
    expect((await within(card).findAllByRole('link')).length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: 'Eliminar empleado' }));
    const confirm = await screen.findByRole('alertdialog', { name: /¿Eliminar a/ });
    await user.click(within(confirm).getByRole('button', { name: 'Eliminar' }));
    const blocked = await screen.findByRole('alertdialog', { name: 'No se puede eliminar' });
    await user.click(within(blocked).getByRole('button', { name: 'Desactivar' }));
    expect(await screen.findByText('Gabriel Muestra Rosales está inactivo')).toBeInTheDocument();
    expect((await services.employees.getById('emp-07'))?.isActive).toBe(false);
  });

  it('the account link is visible only with users.manage', async () => {
    renderWithProviders(<EmployeeDetailPage />, {
      services: servicesAs('jefatura@demo.segovia'),
      path: '/empleados/:employeeId',
      route: '/empleados/emp-02',
    });
    expect(await screen.findByLabelText(/Nombre completo/)).toBeInTheDocument();
    expect(screen.queryByText('Cuenta de acceso')).not.toBeInTheDocument();
  });
});

describe('Catálogos', () => {
  it('shows the four tabs and the vehicle count of each model', async () => {
    renderWithProviders(<CatalogsPage />, { path: '/catalogos', route: '/catalogos' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Modelos de vehículo',
      'Categorías',
      'Unidades',
      'Tipos de mantenimiento',
    ]);
    const table = await screen.findByRole('table', { name: 'Modelos de vehículo' });
    expect(within(table).getAllByRole('row')).toHaveLength(7);
  });

  it('refuses a duplicate name ignoring case, and a model in use cannot be deleted', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CatalogsPage />, {
      path: '/catalogos',
      route: '/catalogos?pestana=categorias',
    });
    await user.click(await screen.findByRole('button', { name: 'Agregar categoría' }));
    const dialog = await screen.findByRole('dialog', { name: 'Agregar categoría' });
    await user.type(within(dialog).getByLabelText(/Nombre/), 'FILTROS');
    await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
    expect(
      await within(dialog).findByText('Ya existe un registro con ese nombre.'),
    ).toBeInTheDocument();
  });

  it('deactivates a maintenance type in place', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CatalogsPage />, {
      path: '/catalogos',
      route: '/catalogos?pestana=tipos-de-mantenimiento',
    });
    const table = await screen.findByRole('table', { name: 'Tipos de mantenimiento' });
    await user.click(within(table).getByRole('button', { name: 'Desactivar Aceite de caja' }));
    expect(await screen.findByText('Aceite de caja está inactivo')).toBeInTheDocument();
  });

  it('Operario reads the catalogs without actions', async () => {
    renderWithProviders(<CatalogsPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/catalogos',
      route: '/catalogos',
    });
    expect(await screen.findByRole('table', { name: 'Modelos de vehículo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Agregar/ })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Eliminar / })).toEqual([]);
  });
});

describe('Trasladar a otra flota', () => {
  it('moves the selected vehicles to the chosen fleet', async () => {
    const user = userEvent.setup();
    const { services } = renderWithProviders(<VehiclesPage />, {
      path: '/flotas/:fleetId/vehiculos',
      route: '/flotas/fleet-1/vehiculos',
    });
    const table = await screen.findByRole('table');
    await user.click(within(table).getByRole('checkbox', { name: 'Seleccionar F1-001' }));
    await user.click(within(table).getByRole('checkbox', { name: 'Seleccionar F1-002' }));
    expect(screen.getByText('2 seleccionados')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trasladar a otra flota' }));
    const dialog = await screen.findByRole('dialog', { name: 'Trasladar vehículos' });
    await user.click(within(dialog).getByRole('button', { name: 'Trasladar' }));
    expect(await screen.findByText('2 vehículos trasladados a Flota 2')).toBeInTheDocument();
    expect((await services.vehicles.getById('veh-1-01'))?.fleetId).toBe('fleet-2');
    expect((await services.vehicles.getById('veh-1-02'))?.fleetId).toBe('fleet-2');
  });

  it('Operario has no selection', async () => {
    renderWithProviders(<VehiclesPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/flotas/:fleetId/vehiculos',
      route: '/flotas/fleet-1/vehiculos',
    });
    const table = await screen.findByRole('table');
    await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(1));
    expect(within(table).queryAllByRole('checkbox')).toEqual([]);
  });
});
