import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { testFileStorage, testServices } from '@/data/mock/test-utils';
import { renderWithProviders } from '@/test/render';
import { DiagnosesPage } from './workshop/DiagnosesPages';
import { DiagnosisDetailPage } from './workshop/DiagnosisDetailPage';
import { WorkOrderDetailPage } from './workshop/WorkOrderDetailPage';
import { WorkOrdersPage } from './workshop/WorkOrdersPages';

/** Phase D screens: Diagnósticos (process 1) and Órdenes de trabajo (process 4). */

const servicesAs = (email = 'admin@demo.segovia') =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

describe('Diagnósticos', () => {
  it('lists the diagnoses and filters by state, kept in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<DiagnosesPage />, {
      services: servicesAs(),
      path: '/diagnosticos',
      route: '/diagnosticos',
    });
    const table = await screen.findByRole('table', { name: 'Diagnósticos' });
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    await user.selectOptions(screen.getByLabelText('Estado'), 'rejected');
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(2));
    expect(router.state.location.search).toContain('estado=rejected');
  });

  it('approving with a shortage shows the work order and the draft purchase', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DiagnosisDetailPage />, {
      services: servicesAs(),
      path: '/diagnosticos/:diagnosisId',
      route: '/diagnosticos/dx-1',
    });
    expect((await screen.findAllByText(/Faltan 1/)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Aprobar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Aprobar diagnóstico' });
    await user.selectOptions(within(dialog).getByLabelText(/Mecánico/), 'emp-04');
    await user.click(within(dialog).getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByRole('link', { name: /Orden de trabajo OT-0000/ })).toBeVisible();
    expect(
      await screen.findByRole('link', { name: /Compra OC-0000\d+ \(borrador\)/ }),
    ).toBeVisible();
    expect(screen.getByText('Aprobado')).toBeInTheDocument();
  });

  it('the Operario sees no Aprobar nor Rechazar; a rejection needs a reason', async () => {
    const operator = renderWithProviders(<DiagnosisDetailPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/diagnosticos/:diagnosisId',
      route: '/diagnosticos/dx-1',
    });
    await screen.findByText('Ruido en frenos traseros al detenerse');
    expect(screen.queryByRole('button', { name: 'Aprobar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
    operator.unmount();

    const user = userEvent.setup();
    renderWithProviders(<DiagnosisDetailPage />, {
      services: servicesAs('jefatura@demo.segovia'),
      path: '/diagnosticos/:diagnosisId',
      route: '/diagnosticos/dx-1',
    });
    await user.click(await screen.findByRole('button', { name: 'Rechazar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar diagnóstico' });
    await user.type(within(dialog).getByLabelText(/Motivo/), 'No');
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Escribe el motivo del rechazo (al menos 5 caracteres).',
    );
  });
});

describe('Órdenes de trabajo', () => {
  it('lists the orders with number, state and computed cost', async () => {
    renderWithProviders(<WorkOrdersPage />, {
      services: servicesAs(),
      path: '/ordenes-de-trabajo',
      route: '/ordenes-de-trabajo',
    });
    const table = await screen.findByRole('table', { name: 'Órdenes de trabajo' });
    expect(within(table).getByRole('link', { name: 'OT-000001' })).toBeInTheDocument();
    expect(within(table).getByText('En curso')).toBeInTheDocument();
    expect(within(table).getAllByText('$12.50').length).toBeGreaterThan(0);
  });

  it('closing with too little stock lists what is missing; with stock it closes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<WorkOrderDetailPage />, {
      services: servicesAs('operario@demo.segovia'),
      path: '/ordenes-de-trabajo/:workOrderId',
      route: '/ordenes-de-trabajo/wo-3',
    });
    const [qty] = await screen.findAllByLabelText(/^Cantidad /);
    if (!qty) throw new Error('no quantity input');
    await user.clear(qty);
    await user.type(qty, '999');
    await user.tab();
    expect(await screen.findByText(/No alcanza la existencia/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar orden' }));
    let dialog = await screen.findByRole('dialog', { name: 'Cerrar orden de trabajo' });
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar orden' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Falta existencia para cerrar:');
    expect(within(alert).getAllByRole('listitem')).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    const [fixed] = await screen.findAllByLabelText(/^Cantidad /);
    if (!fixed) throw new Error('no quantity input');
    await user.clear(fixed);
    await user.type(fixed, '1');
    await user.tab();
    await waitFor(() => expect(screen.queryByText(/No alcanza la existencia/)).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Cerrar orden' }));
    dialog = await screen.findByRole('dialog', { name: 'Cerrar orden de trabajo' });
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar orden' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cerrar orden' })).toBeNull());
    // The badge and the "Cerrada" date label.
    expect(screen.getAllByText('Cerrada').length).toBe(2);
  });
});
