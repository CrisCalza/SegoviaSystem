import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Badge, DueBadge, VehicleStatusBadge } from './Badge';
import { Button } from './Button';
import { Input } from './Input';
import { Table } from './Table';
import { Tabs } from './Tabs';

describe('Button', () => {
  it('is a real button and disables itself while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Guardar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Input', () => {
  it('associates the label and exposes errors', () => {
    render(<Input label="Placa" error="La placa es obligatoria" />);
    const input = screen.getByLabelText('Placa');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('La placa es obligatoria');
  });
});

describe('Badge', () => {
  it('maps vehicle status to Spanish labels', () => {
    render(<VehicleStatusBadge status="in_shop" />);
    expect(screen.getByText('En taller')).toBeInTheDocument();
  });

  it('shows Próximo / Vencido for due dates', () => {
    const today = new Date(2026, 10, 22);
    const { rerender } = render(<DueBadge dueOn="2026-11-30" today={today} />);
    expect(screen.getByText('Próximo')).toBeInTheDocument();
    rerender(<DueBadge dueOn="2026-11-01" today={today} />);
    expect(screen.getByText('Vencido')).toBeInTheDocument();
    rerender(<Badge tone="neutral">Fuera de servicio</Badge>);
    expect(screen.getByText('Fuera de servicio')).toBeInTheDocument();
  });
});

describe('Table', () => {
  it('renders both the mobile card list and the table', () => {
    render(
      <Table
        caption="Vehículos"
        rows={[{ id: '1', plate: 'C-1' }]}
        getRowKey={(r) => r.id}
        columns={[{ key: 'plate', header: 'Placa', primary: true, render: (r) => r.plate }]}
      />,
    );
    expect(screen.getByRole('list', { name: 'Vehículos' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Vehículos' })).toBeInTheDocument();
  });
});

describe('Tabs', () => {
  function Harness() {
    const [value, setValue] = useState('a');
    return (
      <Tabs
        label="Detalle"
        value={value}
        onChange={setValue}
        items={[
          { id: 'a', label: 'Uno', content: 'Panel uno' },
          { id: 'b', label: 'Dos', content: 'Panel dos' },
        ]}
      />
    );
  }

  it('switches panels with the keyboard', async () => {
    render(<Harness />);
    screen.getByRole('tab', { name: 'Uno' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Dos' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Dos' })).toHaveFocus();
    expect(screen.getByText('Panel dos')).toBeVisible();
  });
});
