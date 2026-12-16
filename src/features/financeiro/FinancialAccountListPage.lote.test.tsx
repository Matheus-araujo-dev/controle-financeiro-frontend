import type { StatusContaCodigo } from '../../types/financeiro';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError, type AxiosResponse } from 'axios';
import { FinancialAccountListPage } from './FinancialAccountListPage';
import { useAuthStore } from '../../store/auth-store';
import { useNotificationStore } from '../../store/notification-store';
import { todayIso } from '../../shared/date';

const item = (id: string, descricao: string, valorLiquido: number, extra: Record<string, unknown> = {}) => ({
  id, descricao, valorLiquido, statusCodigo: 'PENDENTE', dataVencimento: '2026-12-10', ehRecorrente: false, recebedorNome: 'Fornecedor', ...extra
});

const itens = [
  item('a', 'Aluguel', 1200),
  item('b', 'Internet', 100.1),
  item('c', 'Luz', 200.2, { statusCodigo: 'PARCIAL', valorPago: 50 }),
  item('d', 'Mercado no cartão', 80, { cartaoId: 'cartao-1', faturaCartaoId: 'fat-1' }),
  item('e', 'Já paga', 10, { statusCodigo: 'LIQUIDADA' })
];

function buildConfig(tipo: 'pagar' | 'receber' = 'pagar') {
  return {
    key: tipo === 'pagar' ? 'contas-pagar' : 'contas-receber',
    tipo,
    title: 'Contas',
    singularTitle: 'Conta',
    routeBase: tipo === 'pagar' ? '/contas-pagar' : '/contas-receber',
    personLabel: 'Recebedor',
    personRole: 'recebedor' as const,
    defaultFilters: { page: 1, pageSize: 10, search: '', statusCodigo: [] as StatusContaCodigo[] },
    defaultValues: {} as never,
    list: vi.fn().mockResolvedValue({ items: itens, page: 1, pageSize: 10, totalItems: itens.length, totalPages: 1, summary: { totalRegistros: 5, valorTotal: 0 } }) as never,
    detail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    liquidar: vi.fn().mockResolvedValue({ id: 'a' }),
    liquidarLote: vi.fn(),
    estornar: vi.fn(),
    cancelar: vi.fn(),
    toFormValues: vi.fn(),
    loadPessoaOptions: vi.fn().mockResolvedValue([]),
    loadResponsavelOptions: vi.fn().mockResolvedValue([]),
    loadFormaPagamentoOptions: vi.fn().mockResolvedValue([{ label: 'Pix', value: 'fp1', ehCartao: false, baixarAutomaticamente: false }]),
    loadContaBancariaOptions: vi.fn().mockResolvedValue([{ label: 'Conta principal', value: 'cb1' }, { label: 'Reserva', value: 'cb2' }]),
    loadCartaoOptions: vi.fn(),
    loadRateioOptions: vi.fn(),
    buildSummaryItems: () => []
  };
}

function ok(id: string, valor: number) {
  return { id, sucesso: true, statusCodigo: 'LIQUIDADA', valorLiquidado: valor, erro: null };
}

describe('FinancialAccountListPage — liquidação em lote (S3)', () => {
  let queryClient: QueryClient;

  function renderPage(config: ReturnType<typeof buildConfig>) {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <FinancialAccountListPage config={config} />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  async function escolherConta(dialog: HTMLElement, nome: string) {
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Conta bancária' }));
    await userEvent.click(await screen.findByRole('option', { name: nome }));
  }

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    sessionStorage.clear();
    localStorage.clear();
    useNotificationStore.getState().clear();
    useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Eu', workspace: { id: 'w1', nome: 'Casa', papel: 'Administrador' } } });
  });
  afterEach(() => useAuthStore.setState({ currentUser: null }));

  it('só contas liquidáveis têm caixa de seleção', async () => {
    renderPage(buildConfig());
    await screen.findAllByText('Aluguel');

    expect(screen.getByRole('checkbox', { name: 'Selecionar Aluguel' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Luz' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Selecionar Mercado no cartão' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Selecionar Já paga' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('lote-bar')).not.toBeInTheDocument();
  });

  it('mostra o total do saldo em aberto, liquida tudo e limpa a seleção', async () => {
    const config = buildConfig();
    config.liquidarLote.mockResolvedValue({ total: 3, liquidadas: 3, falhas: 0, itens: [ok('a', 1200), ok('b', 100.1), ok('c', 150.2)] });
    renderPage(config);
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todas as linhas desta página' }));
    // 1200 + 100,10 + (200,20 − 50 já pagos) = 1.450,30, sem resíduo de ponto flutuante.
    expect(screen.getByTestId('lote-bar')).toHaveTextContent(/3 selecionadas · R\$\s?1\.450,30/);
    await userEvent.click(screen.getByRole('button', { name: /^(Pagar|Receber) \d+ contas?$/  }));

    const dialog = await screen.findByRole('dialog', { name: '3 contas selecionadas' });
    expect(within(dialog).getByTestId('lote-total')).toHaveTextContent(/R\$\s?1\.450,30/);
    expect(within(within(dialog).getByRole('list', { name: 'Contas selecionadas' })).getAllByRole('listitem')).toHaveLength(3);
    // Duas contas bancárias e nenhuma lembrada: não há padrão, e a falta é apontada.
    await userEvent.click(within(dialog).getByRole('button', { name: /^Liquidar 3 contas/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Escolha a conta bancária.');
    expect(config.liquidarLote).not.toHaveBeenCalled();

    await escolherConta(dialog, 'Reserva');
    await userEvent.click(within(dialog).getByRole('button', { name: /^Liquidar 3 contas/ }));

    await waitFor(() => expect(config.liquidarLote).toHaveBeenCalledWith({ ids: ['a', 'b', 'c'], dataLiquidacao: todayIso(), contaBancariaId: 'cb2' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByTestId('lote-bar')).not.toBeInTheDocument();
    // A conta usada fica lembrada para a próxima liquidação (S4).
    expect(JSON.parse(localStorage.getItem('liquidacao-last:u1:w1:pagar')!)).toMatchObject({ contaBancariaId: 'cb2' });
  }, 30000);

  it('falha parcial: as que falharam continuam selecionadas, com o motivo, e dá para tentar de novo', async () => {
    const config = buildConfig();
    config.liquidarLote
      .mockResolvedValueOnce({
        total: 2, liquidadas: 1, falhas: 1,
        itens: [ok('a', 1200), { id: 'b', sucesso: false, statusCodigo: null, valorLiquidado: null, erro: 'Conta bancária inativa.' }]
      })
      .mockResolvedValueOnce({ total: 1, liquidadas: 1, falhas: 0, itens: [ok('b', 100.1)] });
    localStorage.setItem('liquidacao-last:u1:w1:pagar', JSON.stringify({ contaBancariaId: 'cb1', formaPagamentoId: 'fp1' }));
    renderPage(config);
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Aluguel' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Internet' }));
    await userEvent.click(screen.getByRole('button', { name: /^(Pagar|Receber) \d+ contas?$/  }));
    const dialog = await screen.findByRole('dialog');
    // Conta e forma lembradas já vêm preenchidas.
    await userEvent.click(within(dialog).getByRole('button', { name: /^Liquidar 2 contas/ }));

    await waitFor(() => expect(config.liquidarLote).toHaveBeenCalledWith({ ids: ['a', 'b'], dataLiquidacao: todayIso(), contaBancariaId: 'cb1', formaPagamentoId: 'fp1' }));
    expect(await within(dialog).findByText('1 conta foi liquidada; 1 não foi.')).toBeInTheDocument();
    const restantes = within(within(dialog).getByRole('list', { name: 'Contas selecionadas' })).getAllByRole('listitem');
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toHaveTextContent('Internet');
    expect(restantes[0]).toHaveTextContent('Conta bancária inativa.');
    expect(screen.getByTestId('lote-bar')).toHaveTextContent('1 selecionada');
    expect(screen.getByTestId('lote-bar')).toHaveTextContent('1 não foi liquidada');
    expect(screen.getByRole('checkbox', { name: 'Selecionar Internet' })).toBeChecked();
    expect(screen.getByText('Não liquidada: Conta bancária inativa.')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar de novo (1)' }));
    await waitFor(() => expect(config.liquidarLote).toHaveBeenLastCalledWith({ ids: ['b'], dataLiquidacao: todayIso(), contaBancariaId: 'cb1', formaPagamentoId: 'fp1' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByTestId('lote-bar')).not.toBeInTheDocument();
  }, 30000);

  it('erro da requisição (ex.: 403 de visualizador) aparece na janela e mantém a seleção', async () => {
    const config = buildConfig('receber');
    config.liquidarLote.mockRejectedValue(
      new AxiosError('x', 'ERR_BAD_REQUEST', undefined, undefined, { status: 403, data: { code: 'FORBIDDEN', message: 'Seu papel não permite alterar dados.' } } as AxiosResponse)
    );
    localStorage.setItem('liquidacao-last:u1:w1:receber', JSON.stringify({ contaBancariaId: 'cb1' }));
    renderPage(config);
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Aluguel' }));
    await userEvent.click(screen.getByRole('button', { name: /^(Pagar|Receber) \d+ contas?$/  }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Data do recebimento')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /^Liquidar 1 conta/ }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Seu papel não permite alterar dados.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByTestId('lote-bar')).toHaveTextContent('1 selecionada');
  }, 30000);

  it('"Limpar" desfaz a seleção; liquidar uma conta sozinha a tira do lote', async () => {
    const config = buildConfig();
    localStorage.setItem('liquidacao-last:u1:w1:pagar', JSON.stringify({ contaBancariaId: 'cb1' }));
    renderPage(config);
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Aluguel' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Internet' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Liquidar' })[0]);
    await screen.findByText('Liquidar lançamento');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(config.liquidar).toHaveBeenCalledWith('a', expect.objectContaining({ contaBancariaId: 'cb1' })));
    await waitFor(() => expect(screen.getByTestId('lote-bar')).toHaveTextContent('1 selecionada'));

    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(screen.queryByTestId('lote-bar')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Internet' })).not.toBeChecked();
  }, 30000);

  it('mais de 100 contas vão em pedidos de até 100', async () => {
    const muitas = Array.from({ length: 101 }, (_, i) => item(`id-${i}`, `Conta ${i}`, 1));
    const config = buildConfig();
    config.list = vi.fn().mockResolvedValue({ items: muitas, page: 1, pageSize: 200, totalItems: 101, totalPages: 1, summary: {} }) as never;
    config.liquidarLote.mockImplementation(async (payload: { ids: string[] }) => ({
      total: payload.ids.length, liquidadas: payload.ids.length, falhas: 0, itens: payload.ids.map((id) => ok(id, 1))
    }));
    localStorage.setItem('liquidacao-last:u1:w1:pagar', JSON.stringify({ contaBancariaId: 'cb1' }));
    renderPage(config);
    await screen.findAllByText('Conta 0');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todas as linhas desta página' }));
    await userEvent.click(screen.getByRole('button', { name: /^(Pagar|Receber) \d+ contas?$/  }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Liquidar 101 contas/ }));

    await waitFor(() => expect(config.liquidarLote).toHaveBeenCalledTimes(2));
    expect(config.liquidarLote.mock.calls[0][0].ids).toHaveLength(100);
    expect(config.liquidarLote.mock.calls[1][0].ids).toEqual(['id-100']);
  }, 60000);
});
