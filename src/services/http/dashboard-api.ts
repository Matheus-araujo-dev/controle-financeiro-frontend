import type {
  DashboardAnomalias,
  DashboardCentralPrevisaoItens,
  DashboardCentralPrevisaoItensFilters,
  DashboardCentralPrevisaoResumo,
  DashboardCentralPrevisaoResumoFilters,
  DashboardComparativoMensal,
  DashboardComparativoMensalFilters,
  DashboardContaGerencialLancamentos,
  DashboardContaGerencialLancamentosFilters,
  DashboardContaGerencialResumo,
  DashboardContaGerencialResumoFilters,
  DashboardContaGerencialSerie,
  DashboardContaGerencialSerieFilters,
  DashboardFluxoCaixa,
  DashboardFluxoCaixaFilters,
  DashboardResumo,
  DashboardResultadoMes,
  DashboardResultadoMesComposicao,
  DashboardResultadoMesTipo,
  DashboardResumoFilters,
  DashboardResponsavelFilters,
  DashboardResponsavelResumo,
  RelatorioAlertasInteligentes,
  RelatorioDre,
  RelatorioInadimplencia,
  RelatorioInadimplenciaFilters
} from '../../types/dashboard';
import { apiClient } from './api-client';

export const dashboardApi = {
  async obterAnomalias(mesReferencia: string) {
    const response = await apiClient.get<DashboardAnomalias>('/dashboard/anomalias', { params: { mesReferencia } });
    return response.data;
  },
  async obterResumo(params: DashboardResumoFilters = {}) {
    const response = await apiClient.get<DashboardResumo>('/dashboard/resumo', { params });
    return response.data;
  },
  async obterFluxoCaixa(params: DashboardFluxoCaixaFilters = {}) {
    const response = await apiClient.get<DashboardFluxoCaixa>('/dashboard/fluxo-caixa', { params });
    return response.data;
  },
  async obterResumoContasGerenciais(params: DashboardContaGerencialResumoFilters = {}) {
    const response = await apiClient.get<DashboardContaGerencialResumo>('/dashboard/contas-gerenciais/resumo', {
      params
    });
    return response.data;
  },
  async obterSerieContasGerenciais(params: DashboardContaGerencialSerieFilters = {}) {
    const response = await apiClient.get<DashboardContaGerencialSerie>('/dashboard/contas-gerenciais/serie', {
      params
    });
    return response.data;
  },
  async obterLancamentosContaGerencial(params: DashboardContaGerencialLancamentosFilters) {
    const response = await apiClient.get<DashboardContaGerencialLancamentos>('/dashboard/contas-gerenciais/lancamentos', {
      params
    });
    return response.data;
  },
  async obterResumoPorResponsaveis(params: DashboardResponsavelFilters = {}) {
    const response = await apiClient.get<DashboardResponsavelResumo>('/dashboard/responsaveis/resumo', { params });
    return response.data;
  },
  async obterResumoCentralPrevisao(params: DashboardCentralPrevisaoResumoFilters = {}) {
    const response = await apiClient.get<DashboardCentralPrevisaoResumo>('/dashboard/central-previsao/resumo', {
      params
    });
    return response.data;
  },
  async obterItensCentralPrevisao(params: DashboardCentralPrevisaoItensFilters = {}) {
    const response = await apiClient.get<DashboardCentralPrevisaoItens>('/dashboard/central-previsao/itens', {
      params
    });
    return response.data;
  },
  async obterComparativoMensal(params: DashboardComparativoMensalFilters = {}) {
    const response = await apiClient.get<DashboardComparativoMensal>('/dashboard/comparativo-mensal', { params });
    return response.data;
  },
  async obterDre(params: { mesReferencia?: string; responsavelId?: string } = {}) {
    const response = await apiClient.get<RelatorioDre>('/relatorios/dre', { params });
    return response.data;
  },
  async obterAlertasInteligentes(mesReferencia?: string) {
    const response = await apiClient.get<RelatorioAlertasInteligentes>('/relatorios/alertas-inteligentes', { params: { mesReferencia } });
    return response.data;
  },
  async obterInadimplencia(params: RelatorioInadimplenciaFilters = {}) {
    const response = await apiClient.get<RelatorioInadimplencia>('/relatorios/inadimplencia', { params });
    return response.data;
  },
  async obterResultadoMes(competencia: string) {
    const response = await apiClient.get<DashboardResultadoMes>('/dashboard/resultado-mes', { params: { competencia } });
    return response.data;
  },
  async obterResultadoMesComposicao(competencia: string, tipo: DashboardResultadoMesTipo) {
    const response = await apiClient.get<DashboardResultadoMesComposicao>('/dashboard/resultado-mes/composicao', {
      params: { competencia, tipo }
    });
    return response.data;
  }
};
