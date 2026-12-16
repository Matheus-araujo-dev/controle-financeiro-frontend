import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConciliacaoDetailPage from './ConciliacaoDetailPage';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { financeiroApi } from '../../services/http/financeiro-api';

vi.mock('../../services/http/conciliacoes-api', () => ({
  conciliacoesApi: { obterPorId: vi.fn(), conciliarItem: vi.fn(), ignorarItem: vi.fn(), criarLancamento: vi.fn(), candidatos: vi.fn(), desfazerItem: vi.fn() }
}));
vi.mock('../../services/http/cadastros-api', () => {
  const vazio = () => Promise.resolve({ items: [], page: 1, pageSize: 200, totalCount: 0, totalPages: 1 });
  return { cadastrosApi: { pessoas: { listar: vazio }, formasPagamento: { listar: vazio }, contasGerenciais: { listar: vazio } } };
});
vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
vi.mock('../../services/http/financeiro-api', () => ({ financeiroApi: { movimentacoes: { listar: vi.fn() } } }));
const candidatos = [
    { id: 'm2', data: '2026-09-06', tipo: 'Saida', descricao: 'Tarifa', statusCodigo: 'R', statusNome: 'Realizada', valor: 10 }
];

const detalhe = {
  id: 'c1', nomeArquivo: 'extrato.ofx', contaBancariaId: 'b1', contaBancariaNome: 'Conta principal',
  periodoInicio: '2026-09-01', periodoFim: '2026-09-30', totalItens: 3, itensConciliados: 1, itensIgnorados: 0, itensPendentes: 2, linhasIgnoradas: 0,
  status: 'EmAndamento',
  itens: [
    { id: 'i1', data: '2026-09-05', descricao: 'PIX MERCADO', valor: -80, tipo: 'Debito', status: 'Pendente',
      movimentacaoVinculadaId: null, movimentacaoVinculada: null, sugestao: { movimentacaoId: 'm1', score: 0.92,
        movimentacao: { id: 'm1', data: '2026-09-05', valor: 80, tipo: 'Saida', descricao: 'Mercado Bom', statusCodigo: 'R', statusNome: 'Realizada' } } },
    { id: 'i2', data: '2026-09-06', descricao: 'TARIFA', valor: -10, tipo: 'Debito', status: 'Pendente',
      movimentacaoVinculadaId: null, movimentacaoVinculada: null, sugestao: null },
    { id: 'i3', data: '2026-09-07', descricao: 'PIX JOAO', valor: 50, tipo: 'Credito', status: 'Conciliado',
      movimentacaoVinculadaId: 'm3', movimentacaoVinculada: { id: 'm3', data: '2026-09-07', valor: 50, tipo: 'Entrada', descricao: 'Aluguel', statusCodigo: 'R', statusNome: 'Realizada' }, sugestao: null }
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
    vi.mocked(conciliacoesApi.candidatos).mockResolvedValue(candidatos as never);
    vi.mocked(conciliacoesApi.desfazerItem).mockResolvedValue(undefined);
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

  it('mostra a movimentação sugerida e a vinculada vindas da API, sem buscar movimentações (UX-W-22)', async () => {
    renderPage();
    await screen.findAllByText('PIX MERCADO');
    expect(screen.getAllByText(/05\/09\/2026 · -R\$\s?80,00 · Mercado Bom · Realizada/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Vinculada: 07\/09\/2026 · R\$\s?50,00 · Aluguel/).length).toBeGreaterThan(0);
    expect(financeiroApi.movimentacoes.listar).not.toHaveBeenCalled();
  });

  it('abre "Criar lançamento" para um item pendente (UX-W-22)', async () => {
    renderPage();
    await screen.findAllByText('TARIFA');
    await userEvent.click(screen.getAllByRole('button', { name: 'Criar lançamento para TARIFA' })[0]);
    expect(await screen.findByRole('dialog', { name: 'Criar lançamento' })).toBeInTheDocument();
    expect(screen.getByLabelText('Descrição')).toHaveValue('TARIFA');
    expect(screen.queryByRole('button', { name: 'Criar lançamento para PIX JOAO' })).not.toBeInTheDocument();
  });

  it('permite escolher manualmente a movimentação de um item sem sugestão (UX-W-22)', async () => {
    renderPage();
    await screen.findAllByText('TARIFA');
    await userEvent.click(screen.getAllByRole('button', { name: 'Escolher movimentação para TARIFA' })[0]);
    await userEvent.click(await screen.findByRole('combobox', { name: 'Movimentação' }));
    await userEvent.click(await screen.findByRole('option', { name: /06\/09\/2026/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Conciliar' }));
    await waitFor(() => expect(conciliacoesApi.conciliarItem).toHaveBeenCalledWith('c1', 'i2', { movimentacaoId: 'm2' }));
    // A lista vem do backend (mesma janela do MCP listar_candidatos_conciliacao_bancaria).
    expect(conciliacoesApi.candidatos).toHaveBeenCalledWith('c1', 'i2');
    expect(financeiroApi.movimentacoes.listar).not.toHaveBeenCalled();
  });

  it('não concilia sem escolher a movimentação', async () => {
    vi.mocked(conciliacoesApi.candidatos).mockResolvedValue([]);
    renderPage();
    await screen.findAllByText('TARIFA');
    await userEvent.click(screen.getAllByRole('button', { name: 'Escolher movimentação para TARIFA' })[0]);
    expect(await screen.findByRole('button', { name: 'Conciliar' })).toBeDisabled();
  });

  it('desfaz a conciliação de um item conciliado, com confirmação', async () => {
    renderPage();
    await screen.findAllByText('PIX JOAO');
    await userEvent.click(screen.getAllByRole('button', { name: 'Desfazer a conciliação de PIX JOAO' })[0]);
    expect(conciliacoesApi.desfazerItem).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(conciliacoesApi.desfazerItem).toHaveBeenCalledWith('c1', 'i3'));
  });

  it('mostra erro quando a conciliação não carrega', async () => {
    vi.mocked(conciliacoesApi.obterPorId).mockRejectedValue(new Error('Conciliação não encontrada'));
    renderPage();
    expect(await screen.findByText('Conciliação não encontrada')).toBeInTheDocument();
  });
});
