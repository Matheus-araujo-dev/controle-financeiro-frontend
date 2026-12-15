import { render, screen } from '@testing-library/react';
import { DashboardKpiGrid } from './DashboardKpiGrid';

describe('DashboardKpiGrid', () => {
  it('mostra "—" quando o resumo não está disponível (UX-W-05)', () => {
    render(<DashboardKpiGrid saldoAtual={null} totalAPagar={null} totalAReceber={null} saldoProjetado={null} numContasPendentes={0} />);
    expect(screen.getAllByText('—')).toHaveLength(4);
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });

  it('sinaliza atualização ao trocar de mês e pinta saldo negativo como erro (UX-W-06)', () => {
    const { container } = render(
      <DashboardKpiGrid saldoAtual={-10} totalAPagar={5} totalAReceber={0} saldoProjetado={0} numContasPendentes={1} updating />
    );
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('1 conta em aberto')).toBeInTheDocument();
    expect(screen.getByText(/-R\$|R\$\s?-/).className).toContain('text-error');
  });

  it('mostra "Nada em aberto" quando não há obrigação', () => {
    render(<DashboardKpiGrid saldoAtual={0} totalAPagar={0} totalAReceber={0} saldoProjetado={0} numContasPendentes={0} />);
    expect(screen.getByText('Nada em aberto')).toBeInTheDocument();
  });
});
