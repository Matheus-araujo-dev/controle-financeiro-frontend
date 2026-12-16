import { dashboardApi } from './dashboard-api';
import { apiClient } from './api-client';

vi.mock('./api-client', () => ({
  apiClient: {
    get: vi.fn()
  }
}));

describe('dashboardApi', () => {
  it('consulta anomalias no mês selecionado', async () => {
    const data = { mesReferencia: '2027-04', completo: true, itens: [] };
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data });
    expect(await dashboardApi.obterAnomalias('2027-04')).toBe(data);
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/anomalias', { params: { mesReferencia: '2027-04' } });
  });
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls the expected summary and cash flow endpoints', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { saldoAtual: 0 } } as never);

    await dashboardApi.obterResumo({
      mesReferencia: '2026-04'
    });

    await dashboardApi.obterFluxoCaixa({
      mesReferencia: '2026-04'
    });

    await dashboardApi.obterResumoContasGerenciais({
      mesReferencia: '2026-04',
      tipo: 'Despesa'
    });

    await dashboardApi.obterSerieContasGerenciais({
      mesReferencia: '2026-04',
      tipo: 'Despesa',
      contaGerencialId: 'cg-1'
    });

    await dashboardApi.obterLancamentosContaGerencial({
      mesReferencia: '2026-04',
      tipo: 'Despesa',
      contaGerencialId: 'cg-1'
    });

    await dashboardApi.obterResumoCentralPrevisao({
      mesReferencia: '2026-04',
      origem: ['CompraPlanejada'],
      status: ['Previsto']
    });

    await dashboardApi.obterItensCentralPrevisao({
      mesReferencia: '2026-04',
      data: '2026-04-15',
      origem: ['CompraPlanejada'],
      status: ['Previsto']
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/resumo', {
      params: {
        mesReferencia: '2026-04'
      }
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/fluxo-caixa', {
      params: {
        mesReferencia: '2026-04'
      }
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/contas-gerenciais/resumo', {
      params: {
        mesReferencia: '2026-04',
        tipo: 'Despesa'
      }
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/contas-gerenciais/serie', {
      params: {
        mesReferencia: '2026-04',
        tipo: 'Despesa',
        contaGerencialId: 'cg-1'
      }
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/contas-gerenciais/lancamentos', {
      params: {
        mesReferencia: '2026-04',
        tipo: 'Despesa',
        contaGerencialId: 'cg-1'
      }
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/central-previsao/resumo', {
      params: {
        mesReferencia: '2026-04',
        origem: ['CompraPlanejada'],
        status: ['Previsto']
      }
    });

    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/central-previsao/itens', {
      params: {
        mesReferencia: '2026-04',
        data: '2026-04-15',
        origem: ['CompraPlanejada'],
        status: ['Previsto']
      }
    });
  });

  it('chama endpoint de resumo por responsáveis', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { itens: [] } } as never);
    await dashboardApi.obterResumoPorResponsaveis({ mesReferencia: '2026-04' });
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/responsaveis/resumo', { params: { mesReferencia: '2026-04' } });
  });

  it('chama endpoint de comparativo mensal', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { meses: [] } } as never);
    await dashboardApi.obterComparativoMensal({ meses: 6 });
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/comparativo-mensal', { params: { meses: 6 } });
  });

  it('chama endpoints do resultado do mês e da composição', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: {} } as never);
    await dashboardApi.obterResultadoMes('2026-12');
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/resultado-mes', { params: { competencia: '2026-12' } });
    await dashboardApi.obterResultadoMesComposicao('2026-12', 'receitas');
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/resultado-mes/composicao', { params: { competencia: '2026-12', tipo: 'receitas' } });
  });
});
