import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';

type Callback = () => void;
const observers: Callback[] = [];

/** ResizeObserver stub: notifies once on observe (like browsers) and on demand. */
class FakeResizeObserver {
  private notified = false;
  constructor(private readonly callback: Callback) {
    observers.push(callback);
  }
  observe() {
    if (this.notified) return;
    this.notified = true;
    queueMicrotask(() => act(() => this.callback()));
  }
  disconnect() {}
  unobserve() {}
}

// Each tab is 100 px wide, laid out one after the other with an 8 px gap.
const WIDTHS: Record<string, number> = { Datos: 100, Mantenimientos: 160, Repuestos: 120 };
function layout() {
  let left = 0;
  for (const tab of screen.getAllByRole('tab')) {
    const width = WIDTHS[tab.textContent ?? ''] ?? 0;
    Object.defineProperty(tab, 'offsetLeft', { configurable: true, value: left });
    Object.defineProperty(tab, 'offsetWidth', { configurable: true, value: width });
    left += width + 8;
  }
}

function Demo() {
  const [value, setValue] = useState('datos');
  return (
    <Tabs
      label="Secciones"
      value={value}
      onChange={setValue}
      items={[
        { id: 'datos', label: 'Datos', content: 'a' },
        { id: 'mant', label: 'Mantenimientos', content: 'b' },
        { id: 'rep', label: 'Repuestos', content: 'c' },
      ]}
    />
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  observers.length = 0;
});

describe('Tabs indicator', () => {
  it('sits under the selected tab, without sliding on load, and slides on change', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    // Measure the layout before the observer's first notification.
    const view = render(<Demo />);
    layout();
    const indicator = await screen.findByTestId('tab-indicator');
    expect(indicator.style.transform).toBe('translateX(0px) scaleX(100)');
    expect(indicator.className).not.toContain('transition-transform');
    // The selected tab hands its underline over to the indicator.
    expect(screen.getByRole('tab', { name: 'Datos' })).toHaveClass('border-transparent');

    await userEvent.click(screen.getByRole('tab', { name: 'Repuestos' }));
    layout();
    await vi.waitFor(() =>
      expect(screen.getByTestId('tab-indicator').style.transform).toBe(
        'translateX(276px) scaleX(120)',
      ),
    );
    expect(screen.getByTestId('tab-indicator')).toHaveClass('transition-transform');

    // A resize notifies the observer again: it is measured once more.
    WIDTHS.Repuestos = 140;
    layout();
    act(() => observers.at(-1)?.());
    expect(screen.getByTestId('tab-indicator').style.transform).toBe(
      'translateX(276px) scaleX(140)',
    );
    view.unmount();
    WIDTHS.Repuestos = 120;
  });

  it('without ResizeObserver the selected tab keeps its own blue underline', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    render(<Demo />);
    expect(screen.queryByTestId('tab-indicator')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Datos' })).toHaveClass('border-primary');
  });
});
