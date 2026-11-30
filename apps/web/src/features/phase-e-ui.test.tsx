import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { AuditPage } from './audit/AuditPage';
import { CatalogsPage } from './catalogs/CatalogsPage';
import { FleetsPage } from './fleets/FleetsPage';
import { VehicleDetailPage } from './vehicles/VehicleDetailPage';

/** Phase E screens: suggested parts, maintenance work orders, retention, audit and dashboard. */

const servicesAs = (email = 'admin@demo.segovia') =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

describe('Fase E', () => {
  it('Catálogos: the suggested parts of a maintenance type', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CatalogsPage />, {
      services: servicesAs(),
      path: '/catalogos',
      route: '/catalogos?pestana=tipos-de-mantenimiento',
    });
    const [button] = await screen.findAllByRole('button', {
      name: 'Repuestos sugeridos de Cambio de aceite',
    });
    if (!button) throw new Error('no button');
    await user.click(button);
    const dialog = await screen.findByRole('dialog', { name: /Repuestos sugeridos: Cambio/ });
    expect(await within(dialog).findByText(/ACE-MOT-15W40/)).toBeInTheDocument();
    expect(within(dialog).getByText(/FIL-ACE-001/)).toBeInTheDocument();
  });

  it('Mantenimientos: Crear orden de trabajo links the new order', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VehicleDetailPage />, {
      services: servicesAs(),
      path: '/vehiculos/:vehicleId',
      route: '/vehiculos/veh-1-01?pestana=mantenimientos',
    });
    const [button] = await screen.findAllByRole('button', {
      name: /^Crear orden de trabajo de /,
    });
    if (!button) throw new Error('no button');
    await user.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Crear orden de trabajo' });
    await user.selectOptions(within(dialog).getByLabelText(/Mecánico/), 'emp-04');
    await user.click(within(dialog).getByRole('button', { name: 'Crear orden' }));
    expect(
      await within(dialog).findByRole('link', { name: 'Ver la orden de trabajo' }),
    ).toBeInTheDocument();
  });

  it('a vehicle with history is not deleted: it offers out of service', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VehicleDetailPage />, {
      services: servicesAs(),
      path: '/vehiculos/:vehicleId',
      route: '/vehiculos/veh-2-02',
    });
    await user.click(await screen.findByRole('button', { name: 'Eliminar vehículo' }));
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    const keep = await screen.findByRole('alertdialog', { name: /tiene historial/ });
    await user.click(within(keep).getByRole('button', { name: 'Marcar como fuera de servicio' }));
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog', { name: /tiene historial/ })).toBeNull(),
    );
    expect((await screen.findAllByText('Fuera de servicio')).length).toBeGreaterThan(0);
  });

  it('Auditoría lists the changes with who made them; the dashboard shows the new figures', async () => {
    const services = servicesAs();
    await services.vehicles.update('veh-1-02', { status: 'out_of_service' });
    const audit = renderWithProviders(<AuditPage />, {
      services,
      path: '/auditoria',
      route: '/auditoria?tabla=vehicles',
    });
    const table = await screen.findByRole('table', { name: 'Auditoría' });
    expect(within(table).getAllByText('Cambio').length).toBeGreaterThan(0);
    audit.unmount();

    renderWithProviders(<FleetsPage />, { services, path: '/flotas', route: '/flotas' });
    expect(await screen.findByText('Repuestos bajo el mínimo')).toBeInTheDocument();
    expect(screen.getByText('Órdenes de trabajo abiertas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver órdenes abiertas y en curso/ })).toHaveAttribute(
      'href',
      '/ordenes-de-trabajo?estado=activas',
    );
  });
});
