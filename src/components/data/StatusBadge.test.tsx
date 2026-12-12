import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';
import { InfoCard } from './InfoCard';

describe('StatusBadge', () => {
  it('usa cor própria para info, diferente de success (CC-03)', () => {
    render(
      <>
        <StatusBadge label="Info" tone="info" />
        <StatusBadge label="Ok" tone="success" />
      </>
    );
    expect(screen.getByText('Info').className).not.toBe(screen.getByText('Ok').className);
  });
});

describe('InfoCard', () => {
  it('mostra rótulo e valor', () => {
    render(<InfoCard icon="event" label="Vencimento" value="10/01/2026" />);
    expect(screen.getByText('Vencimento')).toBeInTheDocument();
    expect(screen.getByText('10/01/2026')).toBeInTheDocument();
  });
});
