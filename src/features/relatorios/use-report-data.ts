import { useCurrentUser } from '../../store/auth-store';
import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { comprasPlanejadasApi } from '../../services/http/compras-planejadas-api';
import { dashboardApi } from '../../services/http/dashboard-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import type { CompraPlanejadaPrioridade, CompraPlanejadaStatus } from '../../types/compras-planejadas';
import type {
  DashboardCentralPrevisaoOrigem,
  DashboardCentralPrevisaoStatus,
  DashboardContaGerencialTipo
} from '../../types/dashboard';
import type {
  ContaFinanceiraListSummary,
  ContaPagarResumo,
  ContaReceberResumo,
  StatusContaCodigo,
  StatusFaturaCodigo
} from '../../types/financeiro';
import { MAX_REPORT_ROWS, type ReportKey, type ReportState } from './relatorios-config';
import { emptyPaged, getMonthRange } from './relatorios-helpers';
import { loadAllReportPages, multiFilterValues, reportNeedsSource, singleFilterValue } from './report-data';

type ReportFilters = {
  referenceMonth: string;
  fluxoDias: string;
  contaTipo: string[];
  responsavelId: string;
  previsaoOrigem: string[];
  previsaoStatus: string[];
  inadimplenciaTipo: string[];
  deferredInadimplenciaSearch: string;
  faturaStatus: string[];
  deferredFaturaSearch: string;
  recorrenciaTipo: string[];
  recorrenciaAtiva: string[];
  deferredRecorrenciaSearch: string;
  compraStatus: string[];
  compraPrioridade: string[];
  deferredCompraSearch: string;
  comparativoMeses: string;
  lancamentosTipo: string[];
  lancamentosStatus: string[];
  lancamentosResponsavelId: string;
  deferredLancamentosSearch: string;
};
export function useReportData(activeReport: ReportKey, filters: ReportFilters) {
  const user = useCurrentUser();
  const { referenceMonth, fluxoDias, contaTipo, responsavelId, previsaoOrigem, previsaoStatus, inadimplenciaTipo, deferredInadimplenciaSearch, faturaStatus, deferredFaturaSearch, recorrenciaTipo, recorrenciaAtiva, deferredRecorrenciaSearch, compraStatus, compraPrioridade, deferredCompraSearch, comparativoMeses, lancamentosTipo, lancamentosStatus, lancamentosResponsavelId, deferredLancamentosSearch } = filters;
  const range = getMonthRange(referenceMonth);
  // O filtro "Tipo" pertence às abas que o exibem; a DRE sempre consulta receitas e despesas.
  const contaTipoAtivo = activeReport === 'dre' ? [] : contaTipo;
  // Fontes compartilhadas (faturas, recorrências, fluxo) só recebem os filtros da aba dona:
  // Cartões e Alertas consultam sem os filtros que o usuário deixou em outra aba.
  const fluxoDiasAtivo = activeReport === 'fluxo-caixa' ? fluxoDias : '30';
  const faturaStatusAtivo = activeReport === 'faturas' ? faturaStatus : [];
  const faturaSearchAtiva = activeReport === 'faturas' ? deferredFaturaSearch : '';
  const recorrenciaTipoAtivo = activeReport === 'recorrencias' ? recorrenciaTipo : [];
  const recorrenciaAtivaAtiva = activeReport === 'recorrencias' ? recorrenciaAtiva : [];
  const recorrenciaSearchAtiva = activeReport === 'recorrencias' ? deferredRecorrenciaSearch : '';
  const sources = [
    { source: 'resumo' as const, filters: { referenceMonth }, queryFn: async (): Promise<ReportState> => ({ resumo: await dashboardApi.obterResumo({ mesReferencia: referenceMonth }) }) },
    { source: 'responsaveis' as const, filters: { referenceMonth }, queryFn: async (): Promise<ReportState> => ({ responsaveis: await dashboardApi.obterResumoPorResponsaveis({ mesReferencia: referenceMonth }) }) },
    { source: 'contasGerenciais' as const, filters: { referenceMonth, contaTipo: contaTipoAtivo, responsavelId }, queryFn: async (): Promise<ReportState> => ({ contasGerenciais: await dashboardApi.obterResumoContasGerenciais({
          mesReferencia: referenceMonth,
          tipo: singleFilterValue<DashboardContaGerencialTipo>(contaTipoAtivo),
          responsavelId: responsavelId || undefined
        }) }) },
    { source: 'fluxoCaixa' as const, filters: { referenceMonth, fluxoDias: fluxoDiasAtivo }, queryFn: async (): Promise<ReportState> => ({ fluxoCaixa: await dashboardApi.obterFluxoCaixa({ mesReferencia: referenceMonth, dias: Number(fluxoDiasAtivo) }) }) },
    { source: 'previsoes' as const, filters: { referenceMonth, previsaoOrigem, previsaoStatus }, queryFn: async (): Promise<ReportState> => {
        // A API aceita uma origem e um status; com várias opções marcadas, filtra-se aqui.
        const previsoes = await dashboardApi.obterResumoCentralPrevisao({
          mesReferencia: referenceMonth,
          origem: singleFilterValue<DashboardCentralPrevisaoOrigem>(previsaoOrigem),
          status: singleFilterValue<DashboardCentralPrevisaoStatus>(previsaoStatus)
        });
        if (previsaoOrigem.length <= 1 && previsaoStatus.length <= 1) return { previsoes };
        return { previsoes: { ...previsoes, itens: previsoes.itens.filter((item) =>
          (previsaoOrigem.length <= 1 || previsaoOrigem.includes(item.origem)) &&
          (previsaoStatus.length <= 1 || previsaoStatus.includes(item.status))) } };
      } },
    { source: 'contasPagarVencidas' as const, filters: { responsavelId, inadimplenciaTipo, deferredInadimplenciaSearch, referenceMonth }, queryFn: async (): Promise<ReportState> => ({ contasPagarVencidas: await ((!inadimplenciaTipo.length || inadimplenciaTipo.includes('pagar'))
          ? loadAllReportPages((page) => financeiroApi.contasPagar.listar({
              page,
              pageSize: MAX_REPORT_ROWS,
              search: deferredInadimplenciaSearch,
              statusCodigo: ['VENCIDA'],
              // Sem data inicial (R2-FE-44): vencidos de meses anteriores continuam em aberto e entram na posição.
              dataFinal: range.end,
              pagadorIds: responsavelId ? [responsavelId] : undefined,
              sortBy: 'dataVencimento',
              sortDirection: 'Asc'
            }))
          : Promise.resolve(emptyPaged<ContaPagarResumo, ContaFinanceiraListSummary>())) }) },
    { source: 'contasReceberVencidas' as const, filters: { responsavelId, inadimplenciaTipo, deferredInadimplenciaSearch, referenceMonth }, queryFn: async (): Promise<ReportState> => ({ contasReceberVencidas: await ((!inadimplenciaTipo.length || inadimplenciaTipo.includes('receber'))
          ? loadAllReportPages((page) => financeiroApi.contasReceber.listar({
              page,
              pageSize: MAX_REPORT_ROWS,
              search: deferredInadimplenciaSearch,
              statusCodigo: ['VENCIDA'],
              // Sem data inicial (R2-FE-44): vencidos de meses anteriores continuam em aberto e entram na posição.
              dataFinal: range.end,
              recebedorIds: responsavelId ? [responsavelId] : undefined,
              sortBy: 'dataVencimento',
              sortDirection: 'Asc'
            }))
          : Promise.resolve(emptyPaged<ContaReceberResumo, ContaFinanceiraListSummary>())) }) },
    { source: 'faturas' as const, filters: { referenceMonth, faturaStatus: faturaStatusAtivo, deferredFaturaSearch: faturaSearchAtiva }, queryFn: async (): Promise<ReportState> => ({ faturas: await loadAllReportPages((page) => financeiroApi.faturas.listar({
          page,
          pageSize: MAX_REPORT_ROWS,
          search: faturaSearchAtiva,
          competencia: referenceMonth,
          statusCodigo: singleFilterValue<StatusFaturaCodigo>(faturaStatusAtivo),
          statusCodigos: multiFilterValues<StatusFaturaCodigo>(faturaStatusAtivo),
          sortBy: 'dataVencimento',
          sortDirection: 'Asc'
        })) }) },
    { source: 'recorrencias' as const, filters: { recorrenciaTipo: recorrenciaTipoAtivo, recorrenciaAtiva: recorrenciaAtivaAtiva, deferredRecorrenciaSearch: recorrenciaSearchAtiva, referenceMonth }, queryFn: async (): Promise<ReportState> => ({ recorrencias: await loadAllReportPages((page) => financeiroApi.recorrencias.listar({
          page,
          pageSize: MAX_REPORT_ROWS,
          search: recorrenciaSearchAtiva,
          tipo: singleFilterValue<'Pagar' | 'Receber'>(recorrenciaTipoAtivo),
          ativa: recorrenciaAtivaAtiva.length === 1 ? recorrenciaAtivaAtiva[0] === 'true' : undefined,
          dataReferenciaInicial: range.start,
          dataReferenciaFinal: range.end,
          sortBy: 'dataInicio',
          sortDirection: 'Asc'
        })) }) },
    { source: 'compras' as const, filters: { responsavelId, compraStatus, compraPrioridade, deferredCompraSearch, referenceMonth }, queryFn: async (): Promise<ReportState> => ({ compras: await loadAllReportPages((page) => comprasPlanejadasApi.listar({
          page,
          pageSize: MAX_REPORT_ROWS,
          search: deferredCompraSearch,
          status: singleFilterValue<CompraPlanejadaStatus>(compraStatus),
          statuses: multiFilterValues<CompraPlanejadaStatus>(compraStatus),
          prioridade: singleFilterValue<CompraPlanejadaPrioridade>(compraPrioridade),
          prioridades: multiFilterValues<CompraPlanejadaPrioridade>(compraPrioridade),
          dataDesejadaInicial: range.start,
          dataDesejadaFinal: range.end,
          pagadorId: responsavelId || undefined,
          sortBy: 'dataDesejada',
          sortDirection: 'Asc'
        })) }) },
    { source: 'comparativo' as const, filters: { comparativoMeses }, queryFn: async (): Promise<ReportState> => ({ comparativo: await dashboardApi.obterComparativoMensal({ meses: Number(comparativoMeses) }) }) },
    { source: 'cartoes' as const, filters: {  }, queryFn: async (): Promise<ReportState> => ({ cartoes: (await loadAllReportPages((page) => cadastrosApi.cartoes.listar({ page, pageSize: 200 }))).items }) },
    { source: 'contasPagarLancamentos' as const, filters: { lancamentosTipo, lancamentosStatus, lancamentosResponsavelId, deferredLancamentosSearch, referenceMonth }, queryFn: async (): Promise<ReportState> => ({ contasPagarLancamentos: await ((!lancamentosTipo.length || lancamentosTipo.includes('pagar'))
          ? loadAllReportPages((page) => financeiroApi.contasPagar.listar({
              page,
              pageSize: MAX_REPORT_ROWS,
              search: deferredLancamentosSearch,
              dataEmissaoInicial: range.start,
              dataEmissaoFinal: range.end,
              pagadorIds: lancamentosResponsavelId ? [lancamentosResponsavelId] : undefined,
              statusCodigo: lancamentosStatus.length ? (lancamentosStatus as StatusContaCodigo[]) : undefined,
              sortBy: 'dataEmissao',
              sortDirection: 'Desc'
            }))
          : Promise.resolve(emptyPaged<ContaPagarResumo, ContaFinanceiraListSummary>())) }) },
    { source: 'contasReceberLancamentos' as const, filters: { lancamentosTipo, lancamentosStatus, lancamentosResponsavelId, deferredLancamentosSearch, referenceMonth }, queryFn: async (): Promise<ReportState> => ({ contasReceberLancamentos: await ((!lancamentosTipo.length || lancamentosTipo.includes('receber'))
          ? loadAllReportPages((page) => financeiroApi.contasReceber.listar({
              page,
              pageSize: MAX_REPORT_ROWS,
              search: deferredLancamentosSearch,
              dataEmissaoInicial: range.start,
              dataEmissaoFinal: range.end,
              recebedorIds: lancamentosResponsavelId ? [lancamentosResponsavelId] : undefined,
              statusCodigo: lancamentosStatus.length ? (lancamentosStatus as StatusContaCodigo[]) : undefined,
              sortBy: 'dataEmissao',
              sortDirection: 'Desc'
            }))
          : Promise.resolve(emptyPaged<ContaReceberResumo, ContaFinanceiraListSummary>())) }) },
  ];
  const results = useQueries({ queries: sources.map(({ source, filters: sourceFilters, queryFn }) => ({
    queryKey: ['relatorios', user?.userId, user?.workspace?.id ?? user?.familia?.id, source, sourceFilters], queryFn, enabled: reportNeedsSource(activeReport, source), staleTime: 30_000
  })) });
  const active = results.filter((_, index) => reportNeedsSource(activeReport, sources[index].source));
  const data = useStableReportState(active.map(result => result.data));
  return { data, loading: active.some(result => result.isFetching), errors: active.filter(result => result.error).map(result => result.error), ready: active.every(result => result.isSuccess && !result.isFetching) };
}

function sameParts(a: readonly unknown[], b: readonly unknown[]) {
  return a.length === b.length && a.every((part, index) => part === b[index]);
}

/**
 * Junta os resultados ativos num único `ReportState` que só muda de referência quando
 * algum resultado muda. Assim os `useMemo(..., [data])` da página não recalculam a cada render.
 */
function useStableReportState(parts: Array<ReportState | undefined>): ReportState {
  const [cache, setCache] = useState(() => ({ parts, data: Object.assign({}, ...parts) as ReportState }));
  if (sameParts(cache.parts, parts)) return cache.data;
  const data: ReportState = Object.assign({}, ...parts);
  setCache({ parts, data });
  return data;
}
