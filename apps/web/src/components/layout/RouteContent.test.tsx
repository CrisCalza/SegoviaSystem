import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ENTRY_WINDOW_MS } from '@/lib/motion';
import { renderWithProviders } from '@/test/render';
import { AppLayout } from './AppLayout';

function renderLayout() {
  return renderWithProviders(<AppLayout />, {
    path: '/',
    route: '/flotas',
    children: [
      { path: 'flotas', element: <h1>Flotas</h1> },
      { path: 'vehiculos', element: <h1>Vehículos</h1> },
    ],
  });
}

describe('Route entry animation', () => {
  it('plays when the pathname changes, never when only the query string changes', async () => {
    const { router } = renderLayout();
    await screen.findByRole('heading', { name: 'Flotas' });
    const first = screen.getByTestId('route-content');
    expect(first).toHaveClass('animate-route', 'page-enter');

    // Filters, search, tab, sort or page in the URL: same element, no replay.
    await act(() => router.navigate('/flotas?estado=in_shop&q=f1'));
    expect(screen.getByTestId('route-content')).toBe(first);

    // The entry ends after the stagger window and does not come back on query changes.
    await waitFor(() => expect(first).not.toHaveClass('page-enter'), {
      timeout: ENTRY_WINDOW_MS + 1000,
    });
    await act(() => router.navigate('/flotas?pestana=repuestos'));
    expect(screen.getByTestId('route-content')).toBe(first);
    expect(first).not.toHaveClass('animate-route');

    // A new pathname mounts a new page that enters again.
    await act(() => router.navigate('/vehiculos'));
    await screen.findByRole('heading', { name: 'Vehículos' });
    const second = screen.getByTestId('route-content');
    expect(second).not.toBe(first);
    expect(second).toHaveClass('animate-route', 'page-enter');
  });
});
