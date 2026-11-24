import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardExpiryBadge } from './CirculationCardPanel';

const today = '2026-11-24';

describe('CardExpiryBadge', () => {
  it('says how many days are left, "Vence hoy" or "Vencida"', () => {
    const { rerender, container } = render(
      <CardExpiryBadge expiresOn="2027-01-03" today={today} />,
    );
    expect(screen.getByText('Vence en 40 días')).toBeInTheDocument();
    rerender(<CardExpiryBadge expiresOn="2026-11-25" today={today} />);
    expect(screen.getByText('Vence en 1 día')).toBeInTheDocument();
    rerender(<CardExpiryBadge expiresOn={today} today={today} />);
    expect(screen.getByText('Vence hoy')).toBeInTheDocument();
    rerender(<CardExpiryBadge expiresOn="2026-11-01" today={today} />);
    expect(screen.getByText('Vencida')).toBeInTheDocument();
    rerender(<CardExpiryBadge expiresOn={null} today={today} />);
    expect(container).toBeEmptyDOMElement();
  });
});
