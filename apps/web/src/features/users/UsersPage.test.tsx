import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { UsersPage } from './UsersPage';

function renderUsers() {
  const { services } = testServices(testFileStorage(), {
    signedInAs: 'admin@demo.segovia',
    guarded: true,
  });
  return { ...renderWithProviders(<UsersPage />, { services }), services };
}

function row(name: string) {
  const table = screen.getByRole('table');
  const cell = within(table).getByText(name);
  const tr = cell.closest('tr');
  if (!tr) throw new Error(`no row for ${name}`);
  return within(tr);
}

describe('UsersPage', () => {
  it('lists name, email, role and state', async () => {
    renderUsers();
    await screen.findByRole('table');
    expect(row('Olga Operaria').getByText('operario@demo.segovia')).toBeInTheDocument();
    expect(
      row('Olga Operaria').getByRole('combobox', { name: 'Rol de Olga Operaria' }),
    ).toHaveValue('operator');
    expect(row('Iris Inactiva').getByText('Inactivo')).toBeInTheDocument();
    // Reserved role: no internal role selected, shown as such.
    expect(row('Pedro Piloto').getByRole('combobox')).toHaveValue('');
    expect(row('Pedro Piloto').getByText(/Sin rol asignado \(Piloto\)/)).toBeInTheDocument();
    expect(row('Ana Admin').getByText('(tú)')).toBeInTheDocument();
  });

  it('changes a role after confirming, with the Spanish labels', async () => {
    const user = userEvent.setup();
    const { services } = renderUsers();
    await screen.findByRole('table');
    await user.selectOptions(row('Olga Operaria').getByRole('combobox'), 'manager');
    const dialog = screen.getByRole('alertdialog', { name: '¿Cambiar el rol?' });
    expect(dialog).toHaveTextContent('Olga Operaria pasará a tener el rol Jefatura.');
    await user.click(within(dialog).getByRole('button', { name: 'Cambiar rol' }));
    expect(await screen.findByText('Olga Operaria ahora es Jefatura')).toBeInTheDocument();
    const stored = (await services.users.list()).find((u) => u.id === 'user-demo-operario');
    expect(stored?.role).toBe('manager');
  });

  it('activates an inactive account and refuses to leave no active Admin', async () => {
    const user = userEvent.setup();
    renderUsers();
    await screen.findByRole('table');
    await user.click(row('Iris Inactiva').getByRole('button', { name: 'Activar a Iris Inactiva' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Activar' }),
    );
    await waitFor(() => expect(row('Iris Inactiva').getByText('Activo')).toBeInTheDocument());

    // The only active Admin cannot demote or deactivate themselves.
    await user.selectOptions(row('Ana Admin').getByRole('combobox'), 'operator');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cambiar rol' }),
    );
    expect(
      await screen.findByText('Debe quedar al menos un Administrador activo.'),
    ).toBeInTheDocument();
    await user.click(row('Ana Admin').getByRole('button', { name: 'Desactivar a Ana Admin' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desactivar' }),
    );
    await waitFor(() =>
      expect(screen.getAllByText('Debe quedar al menos un Administrador activo.')).toHaveLength(2),
    );
    expect(row('Ana Admin').getByRole('combobox')).toHaveValue('fleet_admin');
  });
});
