import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';
import { dashboardApi } from '../../../services/http/dashboard-api';
import { orcamentosApi } from '../../../services/http/orcamentos-api';
import { selectMonthInDateInput } from '../../../test/date-input';

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

vi.mock('../../../services/http/dashboard-api', () => ({
  dashboardApi: {
    obterResumo: vi.fn(),
    obterFluxoCaixa: vi.fn(),
    obterResumoContasGerenciais: vi.fn().mockResolvedValue({
      totalReceitas: 0,
      totalDespesas: 0,
      saldo: 0,
      itens: []
    }),
    obterResultadoMes: vi.fn().mockResolvedValue({ competencia: '2026-07', receitas: 0, despesas: 0, saldo: 0 })
  }
}));

vi.mock('../../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasBancarias: {
      listar: vi.fn().mockResolvedValue({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 })
    }
  }
}));

vi.mock('../../../services/http/orcamentos-api', () => ({
  orcamentosApi: {
    obterPorCompetencia: vi.fn().mockResolvedValue({ itens: [], totalMeta: 0, totalRealizado: 0, percentualConsumido: 0 })
  }
}));

vi.mock('../../../services/http/financeiro-api', () => ({
  financeiroApi: {
    faturas: {
      listar: vi.fn().mockResolvedValue({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 })
    }
  }
}));

vi.mock('../../../services/http/agente-api', () => ({
  agenteApi: {
    obterInsights: vi.fn().mockResolvedValue({ insights: [] })
  }
}));

const resumoMock = {
  saldoAtual: 1150,
  totalAPagar: 1500,
  totalAReceber: 200,
  saldoProjetado: -150,
  riscoSaldoNegativo: true,
  quantidadeAPagar: 2,
  quantidadeAReceber: 1,
  totalAPagarVencido: 800,
  totalAReceberVencido: 0,
  quantidadeAPagarVencidas: 1,
  quantidadeAReceberVencidas: 0,
  quantidadeVencidas: 1,
  quantidadeAVencer: 2,
  contasVencidas: [
    {
      id: 'cp1',
      tipoLancamento: 'ContaPagar',
      descricao: 'Fornecedor atrasado',
      pessoaNome: 'Fornecedor Fase 3',
      dataVencimento: '2026-04-03',
      valor: 800,
      statusCodigo: 'VENCIDA',
      statusNome: 'Vencida'
    }
  ],
  contasAVencer: [
    {
      id: 'cp2',
      tipoLancamento: 'ContaPagar',
      descricao: 'Imposto da semana',
      pessoaNome: 'Fornecedor Fase 3',
      dataVencimento: '2026-04-08',
      valor: 700,
      statusCodigo: 'PENDENTE',
      statusNome: 'Pendente'
    },
    {
      id: 'cr1',
      tipoLancamento: 'ContaReceber',
      descricao: 'Cliente da semana',
      pessoaNome: 'Cliente Fase 3',
      dataVencimento: '2026-04-09',
      valor: 200,
      statusCodigo: 'PENDENTE',
      statusNome: 'Pendente'
    }
  ],
  movimentacoesRecentes: [
    {
      id: 'm1',
      dataMovimentacao: '2026-04-04',
      tipo: 'Entrada',
      natureza: 'Realizada',
      valor: 250,
      observacaoResumida: 'Receita recebida',
      contaPagarId: null,
      contaReceberId: 'cr1',
      faturaCartaoId: null
    }
  ]
} as const;

const fluxoCaixaMock = {
  visao: 'Caixa',
  dataInicial: '2026-04-05',
  dias: 15,
  riscoSaldoNegativo: true,
  itens: [
    {
      data: '2026-04-05',
      saldoInicial: 1150,
      entradasPrevistas: 0,
      saidasPrevistas: 800,
      saldoFinalPrevisto: 350,
      riscoSaldoNegativo: false
    }
  ]
} as const;

const defaultReferenceMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

function mockDashboardBase() {
  vi.mocked(dashboardApi.obterResumo).mockResolvedValue(resumoMock as never);
  vi.mocked(dashboardApi.obterFluxoCaixa).mockResolvedValue(fluxoCaixaMock as never);
}

function renderPage() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads the dashboard and renders real data', async () => {
    mockDashboardBase();

    renderPage();

    expect(await screen.findByText('Saldo Atual')).toBeInTheDocument();
    expect((await screen.findAllByText(/1\.150,00/)).length).toBeGreaterThan(0);
    expect(await screen.findByText('Imposto da semana')).toBeInTheDocument();
    expect(screen.getByText('Cliente da semana')).toBeInTheDocument();
    expect(await screen.findByText('Receita recebida')).toBeInTheDocument();

    await waitFor(() =>
      expect(dashboardApi.obterFluxoCaixa).toHaveBeenLastCalledWith({
        mesReferencia: defaultReferenceMonth
      })
    );
  }, 30000);

  it('renders the KPI cards with the summary values', async () => {
    mockDashboardBase();

    renderPage();

    expect(await screen.findByText('Saldo Atual')).toBeInTheDocument();
    expect(screen.getByText('A Pagar')).toBeInTheDocument();
    expect(screen.getByText('A Receber')).toBeInTheDocument();
    expect(screen.getByText('Projetado')).toBeInTheDocument();
    expect(screen.getByText('no fim do mês')).toBeInTheDocument();
    expect((await screen.findAllByText('R$1.500,00')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('R$200,00').length).toBeGreaterThan(0);
    // A contagem vem do backend (quantidadeAPagar), a mesma base do total.
    expect(screen.getByText('2 contas em aberto')).toBeInTheDocument();
  });

  it('calcula o mês atual a cada montagem, não no carregamento do módulo (BUG-50)', async () => {
    mockDashboardBase();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      // 31/03 às 23h em Brasília já é 01/04 em UTC: o mês continua sendo março.
      vi.setSystemTime(new Date('2026-04-01T02:00:00Z'));
      const first = renderPage();
      await waitFor(() => expect(dashboardApi.obterResumo).toHaveBeenCalledWith({ mesReferencia: '2026-03', contaBancariaIds: undefined }));
      first.unmount();

      vi.setSystemTime(new Date('2026-04-01T12:00:00Z'));
      renderPage();
      await waitFor(() => expect(dashboardApi.obterResumo).toHaveBeenCalledWith({ mesReferencia: '2026-04', contaBancariaIds: undefined }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders the error state when the summary request fails', async () => {
    vi.mocked(dashboardApi.obterResumo).mockRejectedValue(new Error('Falha controlada'));
    vi.mocked(dashboardApi.obterFluxoCaixa).mockResolvedValue(fluxoCaixaMock as never);

    renderPage();

    // UX-W-05: mensagem amigável, KPIs com "—" (nunca R$ 0,00) e nova tentativa.
    expect(await screen.findByText(/Não foi possível carregar o resumo do mês/)).toBeInTheDocument();
    expect(screen.queryByText('Falha controlada')).not.toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByRole('button', { name: 'Tentar novamente' }).length).toBeGreaterThan(0);
  });

  it('reloads the dashboard when the reference month changes', async () => {
    mockDashboardBase();

    renderPage();

    expect(await screen.findByText('Imposto da semana')).toBeInTheDocument();

    await selectMonthInDateInput('Mês de referência do dashboard', '2026-05');

    await waitFor(() =>
      expect(dashboardApi.obterResumo).toHaveBeenLastCalledWith({
        mesReferencia: '2026-05'
      })
    );

    await waitFor(() =>
      expect(dashboardApi.obterFluxoCaixa).toHaveBeenLastCalledWith({
        mesReferencia: '2026-05'
      })
    );

    await waitFor(() =>
      expect(orcamentosApi.obterPorCompetencia).toHaveBeenLastCalledWith('2026-05')
    );
  });
});

describe('DashboardPage — rodada 2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('desabilita "Exportar PDF" quando o resumo não carregou (R2-FE-27)', async () => {
    vi.mocked(dashboardApi.obterResumo).mockRejectedValue(new Error('offline'));
    vi.mocked(dashboardApi.obterFluxoCaixa).mockResolvedValue(fluxoCaixaMock as never);
    renderPage();
    const exportar = await screen.findByRole('button', { name: 'Exportar PDF' });
    await waitFor(() => expect(dashboardApi.obterResumo).toHaveBeenCalled());
    expect(exportar).toBeDisabled();
  }, 30000);

  it('habilita a exportação com os dados e rebusca o resumo em "Atualizar" (R2-FE-08)', async () => {
    mockDashboardBase();
    renderPage();
    await screen.findByText('Saldo Atual');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeEnabled());
    const chamadas = vi.mocked(dashboardApi.obterResumo).mock.calls.length;
    await userEvent.click(await screen.findByRole('button', { name: 'Atualizar dados do dashboard' }));
    await waitFor(() => expect(vi.mocked(dashboardApi.obterResumo).mock.calls.length).toBeGreaterThan(chamadas));
  }, 30000);
});

describe('DashboardPage — mês na URL (S8)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('abre no mês indicado em ?mes= e ignora valor inválido', async () => {
    mockDashboardBase();
    const { unmount } = render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter initialEntries={['/dashboard?mes=2025-03&contas=cb-1']}><DashboardPage /></MemoryRouter>
      </QueryClientProvider>
    );
    await waitFor(() => expect(dashboardApi.obterResumo).toHaveBeenCalledWith({ mesReferencia: '2025-03', contaBancariaIds: ['cb-1'] }));
    unmount();
    vi.clearAllMocks();
    mockDashboardBase();
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter initialEntries={['/dashboard?mes=2025-13']}><DashboardPage /></MemoryRouter>
      </QueryClientProvider>
    );
    await waitFor(() => expect(dashboardApi.obterResumo).toHaveBeenCalledWith({ mesReferencia: defaultReferenceMonth, contaBancariaIds: undefined }));
  }, 30000);
});
