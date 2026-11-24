import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Avatar } from './Avatar';
import { FilterChip } from './FilterChip';
import { PlateTag } from './PlateTag';
import { StatCard } from './StatCard';

describe('StatCard', () => {
  it('shows the label and the number, and a dash while loading', () => {
    const { rerender } = render(
      <StatCard label="Mantenimientos vencidos" value={2} tone="danger" />,
    );
    expect(screen.getByText('Mantenimientos vencidos')).toBeInTheDocument();
    expect(screen.getByText('2')).toHaveClass('text-danger');
    rerender(<StatCard label="Mantenimientos vencidos" value={null} />);
    expect(screen.getByText('–')).toBeInTheDocument();
  });
});

describe('FilterChip', () => {
  it('is a toggle button with aria-pressed and its count in the name', async () => {
    const onClick = vi.fn();
    render(<FilterChip label="En taller" count={4} pressed={false} onClick={onClick} />);
    const chip = screen.getByRole('button', { name: 'En taller 4' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(chip);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('red tone keeps a red border when not pressed', () => {
    render(<FilterChip label="Con mantenimiento vencido" tone="danger" pressed={false} />);
    expect(screen.getByRole('button')).toHaveClass('border-danger', 'text-danger');
  });
});

describe('PlateTag and Avatar', () => {
  it('draws the plate with the plate style, large in the record', () => {
    const { rerender } = render(<PlateTag plate="C-100137" />);
    expect(screen.getByText('C-100137')).toHaveClass('plate');
    rerender(<PlateTag plate="C-100137" size="lg" />);
    expect(screen.getByText('C-100137')).toHaveClass('plate', 'plate-lg');
  });

  it('shows initials and hides the avatar from screen readers', () => {
    render(<Avatar name="Ana María López" />);
    expect(screen.getByText('AL')).toHaveAttribute('aria-hidden', 'true');
  });
});
