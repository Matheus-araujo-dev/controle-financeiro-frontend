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
    expect(screen.getByText('Info').className).toContain('text-info');
  });

  it('todos os tons usam tokens do tema, não a paleta padrão do Tailwind (UX-W-03)', () => {
    const tones = ['success', 'neutral', 'danger', 'warning', 'info'] as const;
    render(<>{tones.map((tone) => <StatusBadge key={tone} label={tone} tone={tone} />)}</>);
    for (const tone of tones) {
      expect(screen.getByText(tone).className).not.toMatch(/(amber|sky|red|emerald|green)-\d/);
    }
  });
});

describe('InfoCard', () => {
  it('mostra rótulo e valor', () => {
    render(<InfoCard icon="event" label="Vencimento" value="10/01/2026" />);
    expect(screen.getByText('Vencimento')).toBeInTheDocument();
    expect(screen.getByText('10/01/2026')).toBeInTheDocument();
  });
});
