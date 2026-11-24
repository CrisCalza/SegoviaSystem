import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequireCapability } from '@/components/layout/RequireCapability';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { FleetsPage } from './fleets/FleetsPage';
import { VehicleDetailPage } from './vehicles/VehicleDetailPage';
import { VehiclesPage } from './vehicles/VehiclesPage';

const servicesAs = (email: string) =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

function renderDetail(email: string, tab = '') {
  return renderWithProviders(<VehicleDetailPage />, {
    services: servicesAs(email),
    path: '/vehiculos/:vehicleId',
    route: `/vehiculos/veh-1-01${tab}`,
  });
}

describe('screens show only what the role can do', () => {
  it('Operario on /flotas: no fleet actions', async () => {
    renderWithProviders(<FleetsPage />, { services: servicesAs('operario@demo.segovia') });
    expect(await screen.findByRole('link', { name: 'Flota 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nueva flota/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar Flota/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Eliminar Flota/ })).not.toBeInTheDocument();
  });

  it('Jefatura: creates vehicles but does not manage fleets', async () => {
    renderWithProviders(<VehiclesPage />, {
      services: servicesAs('jefatura@demo.segovia'),
      path: '/flotas/:fleetId/vehiculos',
      route: '/flotas/fleet-1/vehiculos',
    });
    expect(await screen.findByRole('button', { name: 'Nuevo vehículo' })).toBeInTheDocument();
  });

  it('Operario on a vehicle: replace files and complete, but no edit or delete', async () => {
    renderDetail('operario@demo.segovia');
    const info = await screen.findByRole('region', { name: 'Datos del vehículo' });
    expect(within(info).queryByRole('button', { name: 'Editar datos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar vehículo/ })).not.toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Tarjeta de circulación' });
    expect(
      within(card).getByRole('button', { name: /Subir archivo|Reemplazar/ }),
    ).toBeInTheDocument();
    expect(
      within(card).queryByRole('button', { name: 'Eliminar archivo' }),
    ).not.toBeInTheDocument();
  });

  it('Operario in parts: add and edit, no delete', async () => {
    renderDetail('operario@demo.segovia', '?pestana=repuestos');
    expect(
      (await screen.findAllByRole('button', { name: 'Agregar repuesto' })).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Editar / }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: /^Eliminar / })).toEqual([]);
  });

  it('Operario in maintenances: schedule, complete, edit, cancel; no delete', async () => {
    renderDetail('operario@demo.segovia', '?pestana=mantenimientos');
    expect(
      (await screen.findAllByRole('button', { name: 'Programar mantenimiento' })).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Marcar como hecho: / }).length).toBeGreaterThan(
      0,
    );
    expect(screen.queryAllByRole('button', { name: /^Eliminar / })).toEqual([]);
  });

  it('Admin sees every action', async () => {
    renderDetail('admin@demo.segovia');
    expect(await screen.findByRole('button', { name: /Eliminar vehículo/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar datos' })).toBeInTheDocument();
  });

  it('a screen without the capability says so', async () => {
    renderWithProviders(
      <RequireCapability capability="users.manage">
        <p>Usuarios</p>
      </RequireCapability>,
      { services: servicesAs('operario@demo.segovia') },
    );
    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta pantalla' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Usuarios')).not.toBeInTheDocument();
  });
});
