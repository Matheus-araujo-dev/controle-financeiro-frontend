import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MovimentacaoDetailPage } from './MovimentacaoDetailPage';
import { financeiroApi } from '../../services/http/financeiro-api';
import { notify } from '../../store/notification-store';

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    movimentacoes: { obterPorId: vi.fn(), editarTransferencia: vi.fn() },
    transferencias: { obterPorId: vi.fn() },
    contasPagar: { obterPorId: vi.fn() },
    contasReceber: { obterPorId: vi.fn() }
  }
}));

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasBancarias: {
      listar: vi.fn().mockResolvedValue({
        items: [
          { id: 'cb1', nome: 'Conta corrente' },
          { id: 'cb2', nome: 'Poupança' }
        ],
        page: 1, pageSize: 100, totalItems: 2, totalPages: 1
      })
    }
  }
}));

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

const base = {
  id: 'm1', tipo: 'Saida', natureza: 'Realizada', valor: 200, dataMovimentacao: '2026-12-10',
  contaBancariaId: 'cb1', contaBancariaNome: 'Conta corrente', responsavelNome: null, statusNome: null,
  observacao: 'Reserva', contaPagarId: null, contaReceberId: null, faturaCartaoId: null,
  transferenciaId: 't1', podeEditar: true
};

const transferencia = {
  id: 't1', contaBancariaOrigemId: 'cb1', origemNome: 'Conta corrente', contaBancariaDestinoId: 'cb2',
  destinoNome: 'Poupança', valor: 200, dataTransferencia: '2026-12-10', descricao: 'Reserva', cancelada: false
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/movimentacoes/m1']}>
        <Routes>
          <Route path="/movimentacoes/:id" element={<MovimentacaoDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MovimentacaoDetailPage — editar transferência', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(financeiroApi.transferencias.obterPorId).mockResolvedValue(transferencia as never);
  });

  it('mostra "Editar" quando a transferência pode ser editada', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(base as never);
    renderPage();
    expect(await screen.findByRole('button', { name: /Editar/ })).toBeInTheDocument();
  });

  it('não mostra "Editar" quando não editável e indica o estorno para vinculadas', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({
      ...base, transferenciaId: null, podeEditar: false, contaPagarId: 'cp1'
    } as never);
    vi.mocked(financeiroApi.contasPagar.obterPorId).mockResolvedValue({ descricao: 'Luz' } as never);
    renderPage();
    expect(await screen.findByText(/use o estorno na origem/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar$/ })).not.toBeInTheDocument();
  });

  it('envia o payload com origem/destino da saída e a observação alterada', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(base as never);
    vi.mocked(financeiroApi.movimentacoes.editarTransferencia).mockResolvedValue(base as never);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Editar/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await waitFor(() => expect(financeiroApi.transferencias.obterPorId).toHaveBeenCalledWith('t1'));

    const obs = screen.getByLabelText('Observação (opcional)');
    await userEvent.clear(obs);
    await userEvent.type(obs, 'Nova obs');
    const salvar = screen.getByRole('button', { name: /Salvar alterações/ });
    await waitFor(() => expect(salvar).toBeEnabled());
    await userEvent.click(salvar);

    await waitFor(() =>
      expect(financeiroApi.movimentacoes.editarTransferencia).toHaveBeenCalledWith('m1', {
        data: '2026-12-10', valor: 200, contaBancariaOrigemId: 'cb1', contaBancariaDestinoId: 'cb2', observacao: 'Nova obs'
      })
    );
    expect(notify).toHaveBeenCalledWith('success', 'Transferência atualizada');
  });

  it('na entrada a conta atual é o destino e a origem vem da transferência; mostra erro da API', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({
      ...base, tipo: 'Entrada', contaBancariaId: 'cb2', contaBancariaNome: 'Poupança'
    } as never);
    vi.mocked(financeiroApi.movimentacoes.editarTransferencia).mockRejectedValue(new Error('Mês fechado'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Editar/ }));
    const salvar = screen.getByRole('button', { name: /Salvar alterações/ });
    await waitFor(() => expect(salvar).toBeEnabled());
    await userEvent.click(salvar);
    await waitFor(() =>
      expect(financeiroApi.movimentacoes.editarTransferencia).toHaveBeenCalledWith('m1', expect.objectContaining({
        contaBancariaOrigemId: 'cb1', contaBancariaDestinoId: 'cb2', observacao: 'Reserva'
      }))
    );
    expect(notify).toHaveBeenCalledWith('error', 'Não foi possível editar a transferência', expect.any(String));
  });
});
