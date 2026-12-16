import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DashboardResumoFinanceiro } from './DashboardResumoFinanceiro';
import { dashboardApi } from '../../../services/http/dashboard-api';

vi.mock('../../../services/http/dashboard-api', () => ({
  dashboardApi: { obterResultadoMesComposicao: vi.fn() }
}));

function renderWidget() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardResumoFinanceiro data={{ competencia: '2026-12', receitas: 100.5, despesas: 30.3, saldo: 70.2 }} referenceMonth="2026-12" />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ResultadoMesComposicaoDialog', () => {
  it('clicar no total de despesas lista os lançamentos que somam o valor exibido', async () => {
    vi.mocked(dashboardApi.obterResultadoMesComposicao).mockResolvedValue({
      competencia: '2026-12', tipo: 'despesas', total: 30.3, quantidade: 2,
      itens: [
        { id: 'a', origem: 'conta_pagar', descricao: 'Mercado', dataVencimento: '2026-12-10', valor: 10.1, status: 'Pendente', itemCartao: false },
        { id: 'b', origem: 'conta_pagar', descricao: 'Compra no cartão', dataVencimento: '2026-12-20', valor: 20.2, status: 'Em fatura', itemCartao: true }
      ]
    });
    renderWidget();
    fireEvent.click(screen.getByRole('button', { name: /compõem as despesas/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Mercado')).toBeInTheDocument());
    expect(screen.getByText('Compra no cartão')).toBeInTheDocument();
    expect(screen.getByText(/2 lançamentos/)).toBeInTheDocument();
    expect(dashboardApi.obterResultadoMesComposicao).toHaveBeenCalledWith('2026-12', 'despesas');
    expect(screen.getByRole('link', { name: /Mercado/ })).toHaveAttribute('href', '/contas-pagar/a');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('receitas: mostra vazio e erro', async () => {
    vi.mocked(dashboardApi.obterResultadoMesComposicao).mockResolvedValueOnce({
      competencia: '2026-12', tipo: 'receitas', total: 0, quantidade: 0, itens: []
    });
    renderWidget();
    fireEvent.click(screen.getByRole('button', { name: /compõem as receitas/i }));
    expect(await screen.findByText(/Nenhum lançamento/)).toBeInTheDocument();
    expect(screen.getByText(/1 lançamento|0 lançamentos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    vi.mocked(dashboardApi.obterResultadoMesComposicao).mockRejectedValueOnce(new Error('x'));
    fireEvent.click(screen.getByRole('button', { name: /compõem as despesas/i }));
    expect(await screen.findByText(/Não foi possível/)).toBeInTheDocument();
  });
});
