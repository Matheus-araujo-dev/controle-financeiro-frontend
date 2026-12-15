import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardTransactionList } from './DashboardTransactionList';
import { agruparTransferencias } from '../dashboard-transferencias';

function wrap(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('DashboardTransactionList', () => {
  it('renders Entrada movimentacao with + sign and primary color', () => {
    wrap(
      <DashboardTransactionList
        movimentacoes={[
          { id: 'm1', dataMovimentacao: '2026-07-15', tipo: 'Entrada', natureza: 'Realizada', valor: 500, observacaoResumida: 'Salário', contaPagarId: null, contaReceberId: 'cr1', faturaCartaoId: null }
        ]}
      />
    );
    expect(screen.getByText(/\+R\$500,00/i)).toBeInTheDocument();
    expect(screen.getByText('Salário')).toBeInTheDocument();
  });

  it('renders Saida movimentacao with - sign and error color', () => {
    wrap(
      <DashboardTransactionList
        movimentacoes={[
          { id: 'm2', dataMovimentacao: '2026-07-16', tipo: 'Saida', natureza: 'Realizada', valor: 200, observacaoResumida: 'Aluguel', contaPagarId: 'cp1', contaReceberId: null, faturaCartaoId: null }
        ]}
      />
    );
    expect(screen.getByText(/−R\$200,00/i)).toBeInTheDocument();
  });

  it('shows fallback text when observacaoResumida is null', () => {
    wrap(
      <DashboardTransactionList
        movimentacoes={[
          { id: 'm3', dataMovimentacao: '2026-07-17', tipo: 'Entrada', natureza: 'Realizada', valor: 100, observacaoResumida: null, contaPagarId: null, contaReceberId: null, faturaCartaoId: null }
        ]}
      />
    );
    expect(screen.getByText('Movimentação financeira')).toBeInTheDocument();
  });

  it('renders empty state when no movimentacoes', () => {
    wrap(<DashboardTransactionList movimentacoes={[]} />);
    expect(screen.getByText('Ver histórico completo')).toBeInTheDocument();
  });

  const lista = [
    { id: 'm1', dataMovimentacao: '2026-07-15', tipo: 'Entrada' as const, natureza: 'Realizada' as const, valor: 500, observacaoResumida: 'Salário', contaPagarId: null, contaReceberId: 'cr1', faturaCartaoId: null },
    { id: 'm2', dataMovimentacao: '2026-07-16', tipo: 'Saida' as const, natureza: 'Realizada' as const, valor: 200, observacaoResumida: 'Aluguel', contaPagarId: 'cp1', contaReceberId: null, faturaCartaoId: null }
  ];

  it('filtra os lançamentos pelo campo "Filtrar..." (UX-W-26)', () => {
    wrap(<DashboardTransactionList movimentacoes={lista} />);
    fireEvent.change(screen.getByLabelText('Filtrar lançamentos recentes'), { target: { value: 'alug' } });
    expect(screen.getByText('Aluguel')).toBeInTheDocument();
    expect(screen.queryByText('Salário')).not.toBeInTheDocument();
  });

  it('"Detalhar" abre a movimentação da linha e não há coluna de status fixa', () => {
    wrap(<DashboardTransactionList movimentacoes={lista} />);
    const links = screen.getAllByRole('link', { name: 'Detalhar' });
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/movimentacoes/m1', '/movimentacoes/m2']);
    expect(screen.queryByText('Confirmado')).not.toBeInTheDocument();
  });

  it('natureza com acento e sem ordenação no widget (UX-W-27)', () => {
    wrap(
      <DashboardTransactionList
        movimentacoes={[
          { id: 'm9', dataMovimentacao: '2026-07-15', tipo: 'Entrada', natureza: 'Economica', valor: 10, observacaoResumida: 'Ajuste', contaPagarId: null, contaReceberId: null, faturaCartaoId: null }
        ]}
      />
    );
    expect(screen.getByText('Econômica')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ordenar/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ordenar por')).not.toBeInTheDocument();
  });

  it('junta as duas pernas de uma transferência numa linha neutra', () => {
    wrap(
      <DashboardTransactionList
        movimentacoes={[
          { id: 't-out', dataMovimentacao: '2026-07-14', tipo: 'Saida', natureza: 'Realizada', valor: 860, observacaoResumida: 'Transferência p/ poupança', contaPagarId: null, contaReceberId: null, faturaCartaoId: null },
          { id: 't-in', dataMovimentacao: '2026-07-14', tipo: 'Entrada', natureza: 'Realizada', valor: 860, observacaoResumida: 'Transferência p/ poupança', contaPagarId: null, contaReceberId: null, faturaCartaoId: null },
          ...lista
        ]}
      />
    );
    expect(screen.getAllByText('Transferência p/ poupança')).toHaveLength(1);
    expect(screen.getByLabelText(/transferência de R\$860,00/)).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Detalhar' });
    expect(links[0]).toHaveAttribute('href', '/movimentacoes/t-out');
  });

  it('não junta movimentações com origem (conta a pagar/receber)', () => {
    const linhas = agruparTransferencias([
      { id: 'a', dataMovimentacao: '2026-07-14', tipo: 'Saida', natureza: 'Realizada', valor: 10, observacaoResumida: 'X', contaPagarId: 'cp', contaReceberId: null, faturaCartaoId: null },
      { id: 'b', dataMovimentacao: '2026-07-14', tipo: 'Entrada', natureza: 'Realizada', valor: 10, observacaoResumida: 'X', contaPagarId: null, contaReceberId: null, faturaCartaoId: null }
    ]);
    expect(linhas).toHaveLength(2);
    expect(linhas.some((l) => l.transferencia)).toBe(false);
  });

  it('no celular usa o extrato compacto: pill só quando não realizada', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn()
    }));
    wrap(
      <DashboardTransactionList
        movimentacoes={[
          ...lista,
          { id: 'p1', dataMovimentacao: '2026-07-17', tipo: 'Saida', natureza: 'Prevista', valor: 50, observacaoResumida: 'Internet', contaPagarId: null, contaReceberId: null, faturaCartaoId: null }
        ]}
      />
    );
    expect(screen.queryByText('Realizada')).not.toBeInTheDocument();
    expect(screen.getByText('Prevista')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Detalhar' })).not.toBeInTheDocument();
  });
});
