import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { comprasPlanejadasApi } from '../../services/http/compras-planejadas-api';
import { dashboardApi } from '../../services/http/dashboard-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import type { ReportKey } from './relatorios-config';
import { pickSingleSelection } from './report-data';
import { useReportData } from './use-report-data';

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: { cartoes: { listar: vi.fn() } }
}));

vi.mock('../../services/http/dashboard-api', () => ({
  dashboardApi: {
    obterResumo: vi.fn(),
    obterResumoPorResponsaveis: vi.fn(),
    obterResumoContasGerenciais: vi.fn(),
    obterFluxoCaixa: vi.fn(),
    obterResumoCentralPrevisao: vi.fn(),
    obterComparativoMensal: vi.fn(),
    obterDre: vi.fn(),
    obterAlertasInteligentes: vi.fn(),
    obterInadimplencia: vi.fn()
  }
}));

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    contasPagar: { listar: vi.fn() },
    contasReceber: { listar: vi.fn() },
    faturas: { listar: vi.fn() },
    recorrencias: { listar: vi.fn() }
  }
}));

vi.mock('../../services/http/compras-planejadas-api', () => ({
  comprasPlanejadasApi: { listar: vi.fn() }
}));

type Filters = Parameters<typeof useReportData>[1];

const baseFilters: Filters = {
  referenceMonth: '2026-03',
  fluxoDias: '30',
  contaTipo: [],
  responsavelId: '',
  previsaoOrigem: [],
  previsaoStatus: [],
  inadimplenciaTipo: [],
  deferredInadimplenciaSearch: '',
  faturaStatus: [],
  deferredFaturaSearch: '',
  recorrenciaTipo: [],
  recorrenciaAtiva: [],
  deferredRecorrenciaSearch: '',
  compraStatus: [],
  compraPrioridade: [],
  deferredCompraSearch: '',
  comparativoMeses: '6',
  lancamentosTipo: [],
  lancamentosStatus: [],
  lancamentosResponsavelId: '',
  deferredLancamentosSearch: ''
};

const emptyPage = { items: [], totalPages: 1, totalItems: 0 };

function previsaoItem(origem: string, status: string) {
  return { data: '2026-03-10', origem, status, tipoMovimentacao: 'Saida', quantidadeItens: 1, valorTotal: 10 };
}

async function renderReport(activeReport: ReportKey, filters: Partial<Filters>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  const view = renderHook(() => useReportData(activeReport, { ...baseFilters, ...filters }), { wrapper });
  await waitFor(() => expect(view.result.current.ready).toBe(true));
  return view.result.current;
}

describe('useReportData — filtros enviados à API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dashboardApi.obterResumo).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterResumoPorResponsaveis).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterResumoContasGerenciais).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterFluxoCaixa).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterComparativoMensal).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterResumoCentralPrevisao).mockResolvedValue({
      itens: [
        previsaoItem('Recorrencia', 'Previsto'),
        previsaoItem('Parcela', 'Previsto'),
        previsaoItem('Parcela', 'Realizado'),
        previsaoItem('CompraPlanejada', 'Previsto')
      ]
    } as never);
    vi.mocked(financeiroApi.contasPagar.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(financeiroApi.contasReceber.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(financeiroApi.faturas.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(financeiroApi.recorrencias.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(comprasPlanejadasApi.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue(emptyPage as never);
  });

  it('mantém a mesma referência de data entre renders sem nova resposta (PERF-09)', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const view = renderHook(() => useReportData('geral', baseFilters), { wrapper });
    await waitFor(() => expect(view.result.current.ready).toBe(true));
    const primeiro = view.result.current.data;
    view.rerender();
    expect(view.result.current.data).toBe(primeiro);
  });

  it('DRE vem do backend (/relatorios/dre) com o responsável e sem o filtro "Tipo"', async () => {
    await renderReport('dre', { contaTipo: ['Despesa'], responsavelId: 'p-1' });

    expect(dashboardApi.obterDre).toHaveBeenCalledWith({ mesReferencia: '2026-03', responsavelId: 'p-1' });
  });

  it('Inadimplência vem do backend com tipo, busca e responsável', async () => {
    await renderReport('inadimplencia', { inadimplenciaTipo: ['pagar'], deferredInadimplenciaSearch: 'luz', responsavelId: 'p-1' });

    expect(dashboardApi.obterInadimplencia).toHaveBeenCalledWith({ mesReferencia: '2026-03', tipo: ['pagar'], search: 'luz', responsavelId: 'p-1' });
  });

  it('Comparativo termina no mês de referência', async () => {
    await renderReport('comparativo', { comparativoMeses: '3' });

    expect(dashboardApi.obterComparativoMensal).toHaveBeenCalledWith({ meses: 3, mesReferencia: '2026-03' });
  });

  it('Contas gerenciais envia o tipo único e não filtra quando os dois tipos estão marcados', async () => {
    await renderReport('contas-gerenciais', { contaTipo: ['Despesa'] });
    expect(dashboardApi.obterResumoContasGerenciais).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: 'Despesa' }));

    await renderReport('contas-gerenciais', { contaTipo: ['Receita', 'Despesa'] });
    expect(dashboardApi.obterResumoContasGerenciais).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: undefined }));
  });

  it('Lançamentos envia todos os status selecionados', async () => {
    await renderReport('lancamentos', { lancamentosStatus: ['PENDENTE', 'VENCIDA'] });

    expect(financeiroApi.contasPagar.listar).toHaveBeenCalledWith(expect.objectContaining({ statusCodigo: ['PENDENTE', 'VENCIDA'] }));
    expect(financeiroApi.contasReceber.listar).toHaveBeenCalledWith(expect.objectContaining({ statusCodigo: ['PENDENTE', 'VENCIDA'] }));
  });

  it('Faturas envia a lista de status em statusCodigos', async () => {
    await renderReport('faturas', { faturaStatus: ['ABERTA', 'PAGA'] });

    const params = vi.mocked(financeiroApi.faturas.listar).mock.calls[0][0];
    expect(params.statusCodigos).toEqual(['ABERTA', 'PAGA']);
    expect(params.statusCodigo).toBeUndefined();
  });

  it('Compras planejadas envia as listas de status e prioridade', async () => {
    await renderReport('compras', { compraStatus: ['Planejada', 'Comprada'], compraPrioridade: ['Alta', 'Media'] });

    const params = vi.mocked(comprasPlanejadasApi.listar).mock.calls[0][0];
    expect(params.statuses).toEqual(['Planejada', 'Comprada']);
    expect(params.prioridades).toEqual(['Alta', 'Media']);
    expect(params.status).toBeUndefined();
    expect(params.prioridade).toBeUndefined();
  });

  it('Recorrências não filtra tipo nem situação quando as duas opções estão marcadas', async () => {
    await renderReport('recorrencias', { recorrenciaTipo: ['Pagar', 'Receber'], recorrenciaAtiva: ['true', 'false'] });

    const params = vi.mocked(financeiroApi.recorrencias.listar).mock.calls[0][0];
    expect(params.tipo).toBeUndefined();
    expect(params.ativa).toBeUndefined();
  });

  it('Recorrências mantém o filtro quando há uma única opção marcada', async () => {
    await renderReport('recorrencias', { recorrenciaTipo: ['Receber'], recorrenciaAtiva: ['false'] });

    const params = vi.mocked(financeiroApi.recorrencias.listar).mock.calls[0][0];
    expect(params.tipo).toBe('Receber');
    expect(params.ativa).toBe(false);
  });

  it('Previsões com várias origens/status envia todas ao servidor, que filtra (mesma regra do MCP)', async () => {
    const result = await renderReport('previsoes', { previsaoOrigem: ['Recorrencia', 'Parcela'], previsaoStatus: ['Previsto', 'Substituido'] });

    expect(dashboardApi.obterResumoCentralPrevisao).toHaveBeenCalledWith({
      mesReferencia: '2026-03', origem: ['Recorrencia', 'Parcela'], status: ['Previsto', 'Substituido']
    });
    // O front não refiltra: exibe exatamente o que a API devolveu.
    expect(result.data.previsoes?.itens).toHaveLength(4);
  });

  it('Previsões com uma única origem filtra no servidor', async () => {
    await renderReport('previsoes', { previsaoOrigem: ['Parcela'] });

    expect(dashboardApi.obterResumoCentralPrevisao).toHaveBeenCalledWith({ mesReferencia: '2026-03', origem: ['Parcela'], status: undefined });
  });
});

describe('useReportData — fontes compartilhadas sem filtros de outra aba (BUG-11)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dashboardApi.obterResumo).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterFluxoCaixa).mockResolvedValue({} as never);
    vi.mocked(dashboardApi.obterComparativoMensal).mockResolvedValue({} as never);
    vi.mocked(financeiroApi.faturas.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(financeiroApi.recorrencias.listar).mockResolvedValue(emptyPage as never);
    vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue(emptyPage as never);
  });

  it('Cartões consulta faturas sem o status e a busca da aba Faturas', async () => {
    await renderReport('cartoes', { faturaStatus: ['PAGA'], deferredFaturaSearch: 'nubank' });

    const params = vi.mocked(financeiroApi.faturas.listar).mock.calls[0][0];
    expect(params.statusCodigo).toBeUndefined();
    expect(params.statusCodigos).toBeUndefined();
    expect(params.search).toBe('');
  });

  it('Alertas inteligentes vêm do backend, sem os filtros de outras abas', async () => {
    await renderReport('alertas', { recorrenciaAtiva: ['false'], recorrenciaTipo: ['Receber'], deferredRecorrenciaSearch: 'x', fluxoDias: '90' });

    expect(dashboardApi.obterAlertasInteligentes).toHaveBeenCalledWith('2026-03');
    expect(financeiroApi.recorrencias.listar).not.toHaveBeenCalled();
  });

  it('Fluxo de caixa mantém o horizonte escolhido', async () => {
    await renderReport('fluxo-caixa', { fluxoDias: '90' });
    expect(dashboardApi.obterFluxoCaixa).toHaveBeenCalledWith({ mesReferencia: '2026-03', dias: 90 });
  });
});

describe('pickSingleSelection', () => {
  it('troca para o valor recém-marcado em vez de manter o primeiro', () => {
    expect(pickSingleSelection('p-1', ['p-1', 'p-2'])).toBe('p-2');
  });

  it('seleciona, mantém e limpa', () => {
    expect(pickSingleSelection('', ['p-1'])).toBe('p-1');
    expect(pickSingleSelection('p-1', ['p-1'])).toBe('p-1');
    expect(pickSingleSelection('p-1', [])).toBe('');
  });
});
