import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MovimentacaoDetailPage } from './MovimentacaoDetailPage';
import { financeiroApi } from '../../services/http/financeiro-api';

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    movimentacoes: { obterPorId: vi.fn() },
    contasPagar: { obterPorId: vi.fn() },
    contasReceber: { obterPorId: vi.fn() }
  }
}));

const movimentacao = {
  id: 'm1', tipo: 'Saida', natureza: 'Realizada', valor: 150.5, dataMovimentacao: '2026-09-10',
  contaBancariaNome: 'Conta principal', responsavelNome: 'Pessoa Teste', statusNome: 'Conciliada', observacao: 'Mercado do mês',
  contaPagarId: 'cp1', contaReceberId: null, faturaCartaoId: null
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/movimentacoes/m1']}>
        <Routes>
          <Route path="/movimentacoes/:id" element={<MovimentacaoDetailPage />} />
          <Route path="/movimentacoes" element={<p>lista de movimentações</p>} />
          <Route path="/contas-pagar/:id" element={<p>conta a pagar aberta</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MovimentacaoDetailPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mostra a saída com a conta a pagar de origem e navega até ela', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(movimentacao as never);
    vi.mocked(financeiroApi.contasPagar.obterPorId).mockResolvedValue({
      descricao: 'Supermercado', pagadorNome: 'Pessoa Teste', recebedorNome: 'Mercado Central', dataVencimento: '2026-09-10',
      valorLiquido: 150.5, statusNome: 'Paga', formaPagamentoNome: 'Pix'
    } as never);
    renderPage();

    expect((await screen.findAllByText('Mercado do mês')).length).toBeGreaterThan(0);
    expect(screen.getByText(/- R\$\s*150,50/)).toBeInTheDocument();
    expect(screen.getByText('Conta principal')).toBeInTheDocument();
    expect(await screen.findByText('Mercado Central')).toBeInTheDocument();
    expect(financeiroApi.contasPagar.obterPorId).toHaveBeenCalledWith('cp1');
    expect(financeiroApi.contasReceber.obterPorId).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText('Conta a pagar'));
    expect(await screen.findByText('conta a pagar aberta')).toBeInTheDocument();
  });

  it('em conta a receber mostra o recebedor como responsável e o pagador à parte (UX-W-34)', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({ ...movimentacao, tipo: 'Entrada', contaPagarId: null, contaReceberId: 'cr1' } as never);
    vi.mocked(financeiroApi.contasReceber.obterPorId).mockResolvedValue({
      descricao: 'Aluguel', pagadorNome: 'Inquilino', recebedorNome: 'Ana', dataVencimento: '2026-09-10',
      valorLiquido: 900, statusNome: 'Recebida', formaPagamentoNome: 'Pix'
    } as never);
    renderPage();
    expect(await screen.findByText('Inquilino')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('mostra erro com volta para a lista quando a movimentação não existe', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockRejectedValue(new Error('404'));
    renderPage();

    expect(await screen.findByText('Movimentação não encontrada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Voltar para movimentações/ }));
    expect(await screen.findByText('lista de movimentações')).toBeInTheDocument();
  });
});
