import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { MovimentacaoDetailPage } from './MovimentacaoDetailPage';
import { financeiroApi } from '../../services/http/financeiro-api';
import { notify } from '../../store/notification-store';

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    movimentacoes: { obterPorId: vi.fn(), editarTransferencia: vi.fn() },
    transferencias: { cancelar: vi.fn() },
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
  contaBancariaId: 'cb1', contaBancariaNome: 'Conta corrente', responsavelId: 'p1', responsavelNome: 'Ana', statusNome: null,
  observacao: 'Reserva', contaPagarId: null, contaReceberId: null, faturaCartaoId: null,
  transferenciaId: 't1', podeEditar: true,
  contaBancariaOrigemId: 'cb1', contaBancariaOrigemNome: 'Conta corrente',
  contaBancariaDestinoId: 'cb2', contaBancariaDestinoNome: 'Poupança',
  movimentacaoVinculadaId: 'm2', movimentacaoVinculadaTipo: 'Entrada', movimentacaoVinculadaContaBancariaNome: 'Poupança'
};

function Tela() {
  const { id } = useParams();
  return id === 'm1' ? <MovimentacaoDetailPage /> : <p>Tela da movimentação {id}</p>;
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/movimentacoes/m1']}>
        <Routes>
          <Route path="/movimentacoes/:id" element={<Tela />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MovimentacaoDetailPage — transferência', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('editável: mostra o formulário direto, sem botão "Editar", com Salvar desabilitado até alterar', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(base as never);
    renderPage();
    const form = await screen.findByRole('form', { name: 'Editar transferência' });
    expect(screen.queryByRole('button', { name: /^Editar$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(form).getByRole('button', { name: /Salvar/ })).toBeDisabled();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('mostra a movimentação vinculada e navega para ela', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(base as never);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Entrada em Poupança/ }));
    expect(await screen.findByText('Tela da movimentação m2')).toBeInTheDocument();
  });

  it('não editável: mostra origem e destino somente leitura', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({ ...base, podeEditar: false } as never);
    renderPage();
    expect(await screen.findByText('Conta de origem')).toBeInTheDocument();
    expect(screen.getByText('Conta de destino')).toBeInTheDocument();
    expect(screen.getAllByText('Poupança').length).toBeGreaterThan(0);
    expect(screen.queryByRole('form', { name: 'Editar transferência' })).not.toBeInTheDocument();
  });

  it('não editável e vinculada a conta indica o estorno', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({
      ...base, transferenciaId: null, podeEditar: false, contaPagarId: 'cp1', movimentacaoVinculadaId: null
    } as never);
    vi.mocked(financeiroApi.contasPagar.obterPorId).mockResolvedValue({ descricao: 'Luz' } as never);
    renderPage();
    expect(await screen.findByText(/use o estorno na origem/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar/ })).not.toBeInTheDocument();
  });

  it('envia o payload com origem/destino e a observação alterada', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(base as never);
    vi.mocked(financeiroApi.movimentacoes.editarTransferencia).mockResolvedValue(base as never);
    renderPage();
    const obs = await screen.findByLabelText('Observação (opcional)');
    await userEvent.clear(obs);
    await userEvent.type(obs, 'Nova obs');
    const salvar = screen.getByRole('button', { name: /Salvar/ });
    await waitFor(() => expect(salvar).toBeEnabled());
    await userEvent.click(salvar);

    await waitFor(() =>
      expect(financeiroApi.movimentacoes.editarTransferencia).toHaveBeenCalledWith('m1', {
        data: '2026-12-10', valor: 200, contaBancariaOrigemId: 'cb1', contaBancariaDestinoId: 'cb2', observacao: 'Nova obs'
      })
    );
    expect(notify).toHaveBeenCalledWith('success', 'Transferência atualizada');
  });

  it('na entrada usa origem/destino do detalhe e mostra o erro da API', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({
      ...base, tipo: 'Entrada', contaBancariaId: 'cb2', contaBancariaNome: 'Poupança',
      movimentacaoVinculadaTipo: 'Saida', movimentacaoVinculadaContaBancariaNome: 'Conta corrente'
    } as never);
    vi.mocked(financeiroApi.movimentacoes.editarTransferencia).mockRejectedValue(new Error('Mês fechado'));
    renderPage();
    expect(await screen.findByRole('button', { name: /Saída em Conta corrente/ })).toBeInTheDocument();
    const obs = screen.getByLabelText('Observação (opcional)');
    await userEvent.type(obs, '!');
    const salvar = screen.getByRole('button', { name: /Salvar/ });
    await waitFor(() => expect(salvar).toBeEnabled());
    await userEvent.click(salvar);
    await waitFor(() =>
      expect(financeiroApi.movimentacoes.editarTransferencia).toHaveBeenCalledWith('m1', expect.objectContaining({
        contaBancariaOrigemId: 'cb1', contaBancariaDestinoId: 'cb2', observacao: 'Reserva!'
      }))
    );
    expect(notify).toHaveBeenCalledWith('error', 'Não foi possível editar a transferência', expect.any(String));
  });

  it('cancela a transferência pelo botão, com confirmação (mesmo serviço do MCP cancelar_transferencia)', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue(base as never);
    vi.mocked(financeiroApi.transferencias.cancelar).mockResolvedValue({} as never);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar transferência' }));
    expect(financeiroApi.transferencias.cancelar).not.toHaveBeenCalled();
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar transferência' }));
    await waitFor(() => expect(financeiroApi.transferencias.cancelar).toHaveBeenCalledWith('t1'));
    expect(notify).toHaveBeenCalledWith('success', 'Transferência cancelada', expect.any(String));
  });

  it('não mostra o botão de cancelar quando a transferência não pode ser alterada', async () => {
    vi.mocked(financeiroApi.movimentacoes.obterPorId).mockResolvedValue({ ...base, podeEditar: false } as never);
    renderPage();
    await screen.findByText('Movimentação vinculada');
    expect(screen.queryByRole('button', { name: 'Cancelar transferência' })).not.toBeInTheDocument();
  });
});
