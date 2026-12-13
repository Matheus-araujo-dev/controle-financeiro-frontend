import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConciliacaoDetailPage from './ConciliacaoDetailPage';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { financeiroApi } from '../../services/http/financeiro-api';

vi.mock('../../services/http/conciliacoes-api', () => ({
  conciliacoesApi: { obterPorId: vi.fn(), conciliarItem: vi.fn(), ignorarItem: vi.fn() }
}));
vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
vi.mock('../../services/http/financeiro-api', () => ({ financeiroApi: { movimentacoes: { listar: vi.fn() } } }));
const movimentacoes = [
    { id: 'm1', dataMovimentacao: '2026-09-05', tipo: 'Saida', natureza: 'Realizada', statusCodigo: 'R', statusNome: 'Realizada', valor: 80 },
    { id: 'm2', dataMovimentacao: '2026-09-06', tipo: 'Saida', natureza: 'Realizada', statusCodigo: 'R', statusNome: 'Realizada', valor: 10 }
];

const detalhe = {
  id: 'c1', nomeArquivo: 'extrato.ofx', contaBancariaId: 'b1', contaBancariaNome: 'Conta principal',
  periodoInicio: '2026-09-01', periodoFim: '2026-09-30', totalItens: 2, itensConciliados: 0, itensIgnorados: 0, itensPendentes: 2, linhasIgnoradas: 0,
  status: 'EmAndamento',
  itens: [
    { id: 'i1', data: '2026-09-05', descricao: 'PIX MERCADO', valor: -80, tipo: 'Debito', status: 'Pendente',
      movimentacaoVinculadaId: null, movimentacaoVinculadaDescricao: null, sugestao: { movimentacaoId: 'm1', score: 0.92 } },
    { id: 'i2', data: '2026-09-06', descricao: 'TARIFA', valor: -10, tipo: 'Debito', status: 'Pendente',
      movimentacaoVinculadaId: null, movimentacaoVinculadaDescricao: null, sugestao: null }
  ]
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/conciliacoes/c1']}>
        <Routes>
          <Route path="/conciliacoes/:id" element={<ConciliacaoDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ConciliacaoDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(conciliacoesApi.obterPorId).mockResolvedValue(detalhe as never);
    vi.mocked(conciliacoesApi.conciliarItem).mockResolvedValue(undefined);
    vi.mocked(conciliacoesApi.ignorarItem).mockResolvedValue(undefined);
    vi.mocked(financeiroApi.movimentacoes.listar).mockResolvedValue({ items: movimentacoes, totalCount: 2 } as never);
  });

  it('concilia o item com a movimentação sugerida', async () => {
    renderPage();
    expect((await screen.findAllByText('PIX MERCADO')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('92%').length).toBeGreaterThan(0);

    await userEvent.click(screen.getAllByRole('button', { name: /Conciliar/ })[0]);
    await waitFor(() => expect(conciliacoesApi.conciliarItem).toHaveBeenCalledWith('c1', 'i1', { movimentacaoId: 'm1' }));
  });

  it('ignora um item sem sugestão', async () => {
    renderPage();
    await screen.findAllByText('TARIFA');
    await userEvent.click(screen.getAllByRole('button', { name: 'Ignorar TARIFA' })[0]);
    expect(conciliacoesApi.ignorarItem).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Ignorar item' }));
    await waitFor(() => expect(conciliacoesApi.ignorarItem).toHaveBeenCalledWith('c1', 'i2'));
  });

  it('mostra data e valor da movimentação sugerida (UX-W-22)', async () => {
    renderPage();
    await screen.findAllByText('PIX MERCADO');
    expect((await screen.findAllByText(/05\/09\/2026 · -R\$\s?80,00 · Realizada/)).length).toBeGreaterThan(0);
  });

  it('permite escolher manualmente a movimentação de um item sem sugestão (UX-W-22)', async () => {
    renderPage();
    await screen.findAllByText('TARIFA');
    await userEvent.click(screen.getAllByRole('button', { name: 'Escolher movimentação para TARIFA' })[0]);
    await userEvent.click(await screen.findByRole('combobox', { name: 'Movimentação' }));
    await userEvent.click(await screen.findByRole('option', { name: /06\/09\/2026/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Conciliar' }));
    await waitFor(() => expect(conciliacoesApi.conciliarItem).toHaveBeenCalledWith('c1', 'i2', { movimentacaoId: 'm2' }));
  });

  it('mostra erro quando a conciliação não carrega', async () => {
    vi.mocked(conciliacoesApi.obterPorId).mockRejectedValue(new Error('Conciliação não encontrada'));
    renderPage();
    expect(await screen.findByText('Conciliação não encontrada')).toBeInTheDocument();
  });
});
