import { apiClient } from './api-client';
import type * as Api from '../../types/generated/api';
import type { ApiContract } from '../../types/api-contract';
import { normalizeContaFilters, normalizeMovimentacaoFilters } from '../../shared/filters';
import type {
  AlterarCategoriaPayload,
  ContaFinanceiraListSummary,
  ContaPagarDetalhe,
  ContaPagarFilters,
  ContaPagarPayload,
  ContaPagarResumo,
  ContaReceberDetalhe,
  ContaReceberFilters,
  ContaReceberPayload,
  ContaReceberResumo,
  EncerrarRecorrenciaPayload,
  FaturaDetalhe,
  FaturaFilters,
  FaturaListSummary,
  FaturaResumo,
  GerarOcorrenciasPayload,
  LiquidacaoPayload,
  CancelarContaPagarPayload,
  CancelarContaReceberPayload,
  CriarReembolsoPayload,
  CancelarReembolsoResponse,
  CriarReembolsoResponse,
  PropagarReembolsoRecorrentePayload,
  PreviaAlteracaoRecorrenciaResponse,
  PropagacaoReembolsoResponse,
  ReembolsoRecorrenteDetalhe,
  MovimentacaoDetalhe,
  MovimentacaoFilters,
  MovimentacaoListSummary,
  MovimentacaoResumo,
  PagarFaturaPayload,
  RecorrenciaFilters,
  RecorrenciaListItem,
  FaturaItem,
  PagedFinanceiro,
  TransferenciaResumo,
  TransferenciaPayload,
  EditarTransferenciaPayload,
  TransferenciaFilters,
  HistoricoEntrada,
  LiquidacaoLotePayload,
  LiquidacaoLoteResultado,
  ConfiguracaoRecorrencia,
  AtualizarConfiguracaoRecorrenciaPayload
} from '../../types/financeiro';

function normalizeFaturaFilters(params: FaturaFilters): Record<string, unknown> {
  const { competencia, competencias, ...rest } = params;
  const result: Record<string, unknown> = { ...rest };
  if (competencias && competencias.length > 0) {
    result.competencias = competencias;
  } else if (competencia) {
    result.competencia = competencia;
  }
  return result;
}

async function getPaged<T, TSummary = unknown>(url: string, params: Record<string, unknown>) {
  const response = await apiClient.get<PagedFinanceiro<T, TSummary>>(url, { params });
  return response.data;
}

async function getById<T>(url: string) {
  const response = await apiClient.get<T>(url);
  return response.data;
}

async function post<T>(url: string, payload?: unknown) {
  const response = await apiClient.post<T>(url, payload);
  return response.data;
}

async function put<T>(url: string, payload: unknown) {
  const response = await apiClient.put<T>(url, payload);
  return response.data;
}

export const financeiroApi = {
  contasPagar: {
    listar: (params: ContaPagarFilters) =>
      getPaged<ContaPagarResumo, ContaFinanceiraListSummary>('/contas-pagar', normalizeContaFilters(params)),
    obterPorId: (id: string) => getById<ContaPagarDetalhe>(`/contas-pagar/${id}`),
    criar: (payload: ContaPagarPayload) => post<ContaPagarDetalhe>('/contas-pagar', payload),
    atualizar: (id: string, payload: ContaPagarPayload) => put<ContaPagarDetalhe>(`/contas-pagar/${id}`, payload),
    /** Só a categoria (rateio): vale para conta liquidada, item de fatura fechada/paga e mês fechado. */
    alterarCategoria: (id: string, payload: AlterarCategoriaPayload) => put<ContaPagarDetalhe>(`/contas-pagar/${id}/categoria`, payload),
    alterarFuturas: (id: string, payload: ContaPagarPayload) => post<ContaPagarDetalhe>(`/contas-pagar/${id}/alterar-futuras`, payload),
    /** Prévia (backend) do alcance de "esta e as futuras": quantas mudam, meses, liquidadas intocadas, editadas sobrescritas. */
    previaAlterarFuturas: (id: string) =>
      getById<PreviaAlteracaoRecorrenciaResponse>(`/contas-pagar/${id}/alterar-futuras/previa?escopo=EstaEFuturas`),
    gerarOcorrencias: (id: string, payload: GerarOcorrenciasPayload) => post<ContaPagarDetalhe>(`/contas-pagar/${id}/gerar-ocorrencias`, payload),
    pausarRecorrencia: (id: string) => post<ContaPagarDetalhe>(`/contas-pagar/${id}/pausar-recorrencia`),
    encerrarRecorrencia: (id: string, payload: EncerrarRecorrenciaPayload) =>
      post<ContaPagarDetalhe>(`/contas-pagar/${id}/encerrar-recorrencia`, payload),
    liquidar: (id: string, payload: LiquidacaoPayload) => post<ContaPagarDetalhe>(`/contas-pagar/${id}/liquidar`, payload),
    /** Liquida cada conta pelo saldo em aberto; responde 200 com o resultado por item, mesmo com falhas. */
    liquidarLote: (payload: LiquidacaoLotePayload) => post<LiquidacaoLoteResultado>('/contas-pagar/liquidar-lote', payload),
    estornar: (id: string) => post<ContaPagarDetalhe>(`/contas-pagar/${id}/estornar`),
    cancelar: (id: string, payload?: CancelarContaPagarPayload) => post<ContaPagarDetalhe>(`/contas-pagar/${id}/cancelar`, payload),
    removerDaFatura: (id: string) => post<void>(`/contas-pagar/${id}/remover-da-fatura`),
    historico: (id: string) => getById<HistoricoEntrada[]>(`/contas-pagar/${id}/historico`)
  },
  contasReceber: {
    listar: (params: ContaReceberFilters) =>
      getPaged<ContaReceberResumo, ContaFinanceiraListSummary>('/contas-receber', normalizeContaFilters(params)),
    obterPorId: (id: string) => getById<ContaReceberDetalhe>(`/contas-receber/${id}`),
    criar: (payload: ContaReceberPayload) => post<ContaReceberDetalhe>('/contas-receber', payload),
    atualizar: (id: string, payload: ContaReceberPayload) => put<ContaReceberDetalhe>(`/contas-receber/${id}`, payload),
    /** Só a categoria (rateio): vale para conta liquidada e mês fechado. */
    alterarCategoria: (id: string, payload: AlterarCategoriaPayload) => put<ContaReceberDetalhe>(`/contas-receber/${id}/categoria`, payload),
    alterarFuturas: (id: string, payload: ContaReceberPayload) => post<ContaReceberDetalhe>(`/contas-receber/${id}/alterar-futuras`, payload),
    /** Prévia (backend) do alcance de "esta e as futuras": quantas mudam, meses, liquidadas intocadas, editadas sobrescritas. */
    previaAlterarFuturas: (id: string) =>
      getById<PreviaAlteracaoRecorrenciaResponse>(`/contas-receber/${id}/alterar-futuras/previa?escopo=EstaEFuturas`),
    gerarOcorrencias: (id: string, payload: GerarOcorrenciasPayload) => post<ContaReceberDetalhe>(`/contas-receber/${id}/gerar-ocorrencias`, payload),
    pausarRecorrencia: (id: string) => post<ContaReceberDetalhe>(`/contas-receber/${id}/pausar-recorrencia`),
    encerrarRecorrencia: (id: string, payload: EncerrarRecorrenciaPayload) =>
      post<ContaReceberDetalhe>(`/contas-receber/${id}/encerrar-recorrencia`, payload),
    liquidar: (id: string, payload: LiquidacaoPayload) => post<ContaReceberDetalhe>(`/contas-receber/${id}/liquidar`, payload),
    liquidarLote: (payload: LiquidacaoLotePayload) => post<LiquidacaoLoteResultado>('/contas-receber/liquidar-lote', payload),
    estornar: (id: string) => post<ContaReceberDetalhe>(`/contas-receber/${id}/estornar`),
    cancelar: (id: string, payload?: CancelarContaReceberPayload) => post<ContaReceberDetalhe>(`/contas-receber/${id}/cancelar`, payload),
    historico: (id: string) => getById<HistoricoEntrada[]>(`/contas-receber/${id}/historico`)
  },
  movimentacoes: {
    listar: (params: MovimentacaoFilters) =>
      getPaged<MovimentacaoResumo, MovimentacaoListSummary>('/movimentacoes', normalizeMovimentacaoFilters(params)),
    obterPorId: (id: string) => getById<MovimentacaoDetalhe>(`/movimentacoes/${id}`),
    editarTransferencia: (id: string, payload: EditarTransferenciaPayload) =>
      put<MovimentacaoDetalhe>(`/movimentacoes/${id}/transferencia`, payload)
  },
  faturas: {
    listar: (params: FaturaFilters) => getPaged<FaturaResumo, FaturaListSummary>('/faturas', normalizeFaturaFilters(params)),
    obterPorId: (id: string) => getById<FaturaDetalhe>(`/faturas/${id}`),
    listarItens: (faturaId: string, params: {
      page: number; pageSize: number; search?: string; pagadorId?: string; sortBy?: string; sortDirection?: string;
      descricao?: string; recebedorIds?: string[]; pagadorIds?: string[]; dataInicial?: string; dataFinal?: string;
      valorMinimo?: number; valorMaximo?: number; gerouReembolso?: boolean; parcelado?: boolean; ehRecorrente?: boolean;
    }) =>
      getPaged<FaturaItem>(`/faturas/${faturaId}/itens`, params as Record<string, unknown>),
    pagar: (id: string, payload: PagarFaturaPayload) => post<FaturaDetalhe>(`/faturas/${id}/pagar`, payload),
    /** Fecha a fatura; o código de pagamento (boleto ou Pix) é opcional. */
    fechar: (id: string, codigoPagamento?: string | null) =>
      post<FaturaDetalhe>(`/faturas/${id}/fechar`, codigoPagamento ? { codigoPagamento } : undefined),
    /** Grava, troca ou remove (nulo/vazio) o código de pagamento da fatura fechada ou paga. */
    definirCodigoPagamento: (id: string, codigoPagamento: string | null) =>
      put<FaturaDetalhe>(`/faturas/${id}/codigo-pagamento`, { codigoPagamento }),
    estornar: (id: string) => post<FaturaDetalhe>(`/faturas/${id}/estornar`),
    reabrir: (id: string) => post<FaturaDetalhe>(`/faturas/${id}/reabrir`),
  },
  reembolsos: {
    criar: (payload: CriarReembolsoPayload) => post<CriarReembolsoResponse>('/reembolsos/contas-pagar', payload),
    // PRD-02: cancela as contas a receber do reembolso e libera a conta de origem para um novo.
    cancelar: (grupoReembolsoId: string) => post<CancelarReembolsoResponse>(`/reembolsos/${grupoReembolsoId}/cancelar`),
    // Backfill: liga um reembolso avulso à recorrência da despesa e gera os que faltam (idempotente).
    aplicarNaRecorrencia: (grupoReembolsoId: string) =>
      post<CriarReembolsoResponse>(`/reembolsos/${grupoReembolsoId}/aplicar-recorrencia`),
    // Edição de reembolso recorrente: prévia (mesmo resumo do MCP) e aplicação no escopo escolhido.
    previaPropagacao: (grupoReembolsoId: string, payload: PropagarReembolsoRecorrentePayload) =>
      post<PropagacaoReembolsoResponse>(`/reembolsos/${grupoReembolsoId}/recorrencia/previa`, payload),
    propagar: (grupoReembolsoId: string, payload: PropagarReembolsoRecorrentePayload) =>
      post<PropagacaoReembolsoResponse>(`/reembolsos/${grupoReembolsoId}/recorrencia/propagar`, payload),
    // Reembolso recorrente na tela de recorrências: modelo, despesa de origem e ocorrências geradas.
    obterRecorrente: (grupoReembolsoId: string) =>
      getById<ReembolsoRecorrenteDetalhe>(`/reembolsos/${grupoReembolsoId}/recorrencia`)
  },
  transferencias: {
    listar: (params: TransferenciaFilters) =>
      getPaged<TransferenciaResumo>('/transferencias', params as Record<string, unknown>),
    obterPorId: (id: string) => getById<TransferenciaResumo>(`/transferencias/${id}`),
    criar: (payload: TransferenciaPayload) => post<TransferenciaResumo>('/transferencias', payload),
    cancelar: (id: string) => post<TransferenciaResumo>(`/transferencias/${id}/cancelar`)
  },
  recorrencias: {
    listar: (params: RecorrenciaFilters) =>
      getPaged<RecorrenciaListItem>('/recorrencias', params),
    obter: (id: string) => getById<RecorrenciaListItem>(`/recorrencias/${id}`),
    pausar: (id: string) => post<RecorrenciaListItem>(`/recorrencias/${id}/pausar`, {}),
    encerrar: (id: string) => post<RecorrenciaListItem>(`/recorrencias/${id}/encerrar`, {}),
    retomar: (id: string) => post<RecorrenciaListItem>(`/recorrencias/${id}/retomar`, {}),
    /** Horizonte de geração da família: qualquer membro lê, só o administrador altera. */
    obterConfiguracao: () => getById<ConfiguracaoRecorrencia>('/recorrencias/configuracao'),
    salvarConfiguracao: (payload: AtualizarConfiguracaoRecorrenciaPayload) =>
      put<ConfiguracaoRecorrencia>('/recorrencias/configuracao', payload)
  }
};
