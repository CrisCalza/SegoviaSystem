import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardExpiryNotice } from './CardExpiryNotice';

const today = new Date(2026, 10, 22);

describe('CardExpiryNotice', () => {
  it('warns when the card is overdue', () => {
    render(<CardExpiryNotice expiresOn="2026-11-01" today={today} />);
    expect(screen.getByRole('status')).toHaveTextContent('La tarjeta de circulación venció el');
  });

  it('warns with the days left within 15 days', () => {
    render(<CardExpiryNotice expiresOn="2026-11-30" today={today} />);
    expect(screen.getByRole('status')).toHaveTextContent('(en 8 días)');
  });

  it('says "hoy" on the expiration day', () => {
    render(<CardExpiryNotice expiresOn="2026-11-22" today={today} />);
    expect(screen.getByRole('status')).toHaveTextContent('vence hoy');
  });

  it('shows a plain date otherwise, and nothing without a date', () => {
    const { container, rerender } = render(
      <CardExpiryNotice expiresOn="2027-06-01" today={today} />,
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(container).toHaveTextContent('Vence el');
    rerender(<CardExpiryNotice expiresOn={null} today={today} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is not shown as a Próximo/Vencido badge', () => {
    render(<CardExpiryNotice expiresOn="2026-11-01" today={today} />);
    expect(screen.queryByText('Vencido')).toBeNull();
    expect(screen.queryByText('Próximo')).toBeNull();
  });
});
