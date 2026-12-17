import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

export type DashboardAnomaliaEvidencia = ApiContract<Api.DashboardAnomaliaEvidencia>;
export type DashboardAnomaliaItem = Omit<ApiContract<Api.DashboardAnomaliaItem, 'valorBase'>, 'evidencias'> & {
  evidencias: DashboardAnomaliaEvidencia[];
};
export type DashboardAnomalias = Omit<ApiContract<Api.DashboardAnomaliasResponse>, 'itens'> & {
  itens: DashboardAnomaliaItem[];
};

import type { NaturezaMovimentacao, TipoMovimentacao } from './financeiro';
export type DashboardTipoLancamento = 'ContaPagar' | 'ContaReceber';

/**
 * Tipo de um item de pendência do resumo: além das contas, a fatura de cartão ainda sem conta consolidada
 * (`id` é o da fatura). Tudo que não é `ContaReceber` é a pagar.
 */
export type DashboardPendenciaTipo = DashboardTipoLancamento | 'FaturaCartao';
export type DashboardContaGerencialTipo = Api.ContaGerencialTipo;
export type DashboardCentralPrevisaoOrigem = Api.DashboardCentralPrevisaoOrigem;
export type DashboardCentralPrevisaoStatus = Api.DashboardCentralPrevisaoStatus;

export type DashboardResumoFilters = {
  mesReferencia?: string;
  dataReferencia?: string;
  diasProjetados?: number;
  contaBancariaIds?: string[];
};

export type DashboardFluxoCaixaFilters = {
  mesReferencia?: string;
  dataInicial?: string;
  dias?: number;
  contaBancariaIds?: string[];
};

export type DashboardContaGerencialResumoFilters = {
  mesReferencia?: string;
  dataInicial?: string;
  dias?: number;
  tipo?: DashboardContaGerencialTipo;
  responsavelId?: string;
};

export type DashboardContaGerencialSerieFilters = {
  mesReferencia?: string;
  dataInicial?: string;
  dias?: number;
  tipo?: DashboardContaGerencialTipo;
  contaGerencialId?: string;
};

export type DashboardContaGerencialLancamentosFilters = {
  mesReferencia?: string;
  dataInicial?: string;
  dias?: number;
  tipo?: DashboardContaGerencialTipo;
  contaGerencialId?: string;
};

export type DashboardCentralPrevisaoResumoFilters = {
  mesReferencia?: string;
  dataInicial?: string;
  dias?: number;
  /** Uma ou mais origens/status: a API filtra e valida (vazio = todos). */
  origem?: DashboardCentralPrevisaoOrigem[];
  status?: DashboardCentralPrevisaoStatus[];
};

export type DashboardCentralPrevisaoItensFilters = DashboardCentralPrevisaoResumoFilters & {
  data?: string;
};

export type DashboardContaResumo = Omit<ApiContract<Api.DashboardContaResumoResponse>, 'tipoLancamento'> & {
  tipoLancamento: DashboardPendenciaTipo;
};

export const ehPendenciaAPagar = (item: Pick<DashboardContaResumo, 'tipoLancamento'>) => item.tipoLancamento !== 'ContaReceber';

/** Rota de detalhe de um item de pendência (conta a pagar, conta a receber ou fatura). */
export const rotaPendencia = (item: Pick<DashboardContaResumo, 'id' | 'tipoLancamento'>) =>
  item.tipoLancamento === 'FaturaCartao'
    ? `/faturas/${item.id}`
    : item.tipoLancamento === 'ContaPagar' ? `/contas-pagar/${item.id}` : `/contas-receber/${item.id}`;

export type DashboardMovimentacaoResumo = Omit<ApiContract<Api.DashboardMovimentacaoResumoResponse, 'observacaoResumida' | 'contaPagarId' | 'contaReceberId' | 'faturaCartaoId'>, 'tipo' | 'natureza'> & {
  tipo: TipoMovimentacao;
  natureza: NaturezaMovimentacao;
};

export type DashboardResumo = Omit<ApiContract<Api.DashboardResumoResponse>, 'contasVencidas' | 'contasAVencer' | 'movimentacoesRecentes'> & {
  contasVencidas: DashboardContaResumo[];
  contasAVencer: DashboardContaResumo[];
  movimentacoesRecentes: DashboardMovimentacaoResumo[];
};

export type DashboardFluxoCaixaDia = ApiContract<Api.DashboardFluxoCaixaDiaResponse>;

export type DashboardFluxoCaixa = Omit<ApiContract<Api.DashboardFluxoCaixaResponse>, 'visao' | 'itens'> & {
  visao: 'Caixa' | 'Economica';
  itens: DashboardFluxoCaixaDia[];
};

export type DashboardContaGerencialResumoItem = Omit<ApiContract<Api.DashboardContaGerencialResumoItemResponse, 'codigo'>, 'tipo'> & {
  tipo: DashboardContaGerencialTipo;
};

export type DashboardContaGerencialResumo = Omit<ApiContract<Api.DashboardContaGerencialResumoResponse>, 'itens'> & {
  itens: DashboardContaGerencialResumoItem[];
};

export type DashboardContaGerencialSerieDia = ApiContract<Api.DashboardContaGerencialSerieDiaResponse>;

export type DashboardContaGerencialSerie = Omit<ApiContract<Api.DashboardContaGerencialSerieResponse, 'contaGerencialId'>, 'tipo' | 'itens'> & {
  tipo: DashboardContaGerencialTipo | null;
  itens: DashboardContaGerencialSerieDia[];
};

export type DashboardContaGerencialLancamentoItem = Omit<ApiContract<Api.DashboardContaGerencialLancamentoItemResponse>, 'tipoLancamento'> & {
  tipoLancamento: DashboardTipoLancamento;
};

export type DashboardContaGerencialLancamentos = Omit<ApiContract<Api.DashboardContaGerencialLancamentosResponse, 'contaGerencialCodigo'>, 'tipo' | 'itens'> & {
  tipo: DashboardContaGerencialTipo;
  itens: DashboardContaGerencialLancamentoItem[];
};

export type DashboardCentralPrevisaoResumoItem = Omit<ApiContract<Api.DashboardCentralPrevisaoResumoItemResponse>, 'tipoMovimentacao' | 'origem' | 'status'> & {
  tipoMovimentacao: TipoMovimentacao;
  origem: DashboardCentralPrevisaoOrigem;
  status: DashboardCentralPrevisaoStatus;
};

export type DashboardCentralPrevisaoResumo = Omit<ApiContract<Api.DashboardCentralPrevisaoResumoResponse>, 'origem' | 'status' | 'itens'> & {
  origem: DashboardCentralPrevisaoOrigem[];
  status: DashboardCentralPrevisaoStatus[];
  itens: DashboardCentralPrevisaoResumoItem[];
};

export type DashboardCentralPrevisaoItem = Omit<ApiContract<Api.DashboardCentralPrevisaoItemResponse, 'pessoaNome' | 'responsavelNome' | 'contaGerencialId' | 'contaGerencialCodigo' | 'contaGerencialDescricao'>, 'tipoMovimentacao' | 'origem' | 'status'> & {
  tipoMovimentacao: TipoMovimentacao;
  origem: DashboardCentralPrevisaoOrigem;
  status: DashboardCentralPrevisaoStatus;
};

export type DashboardCentralPrevisaoItens = Omit<ApiContract<Api.DashboardCentralPrevisaoItensResponse, 'data'>, 'origem' | 'status' | 'itens'> & {
  origem: DashboardCentralPrevisaoOrigem[];
  status: DashboardCentralPrevisaoStatus[];
  itens: DashboardCentralPrevisaoItem[];
};

export type DashboardResponsavelFilters = {
  mesReferencia?: string;
  dataInicial?: string;
  dias?: number;
};

export type DashboardResponsavelItem = ApiContract<Api.DashboardResponsavelItemResponse, 'responsavelId'>;

export type DashboardResponsavelResumo = Omit<ApiContract<Api.DashboardResponsavelResumoResponse>, 'itens'> & {
  itens: DashboardResponsavelItem[];
};

export type DashboardComparativoMensalFilters = {
  meses?: number;
  /** Último mês do comparativo (yyyy-MM); padrão: mês atual. */
  mesReferencia?: string;
};

export type DashboardComparativoMensalItem = ApiContract<Api.DashboardComparativoMensalItemResponse, 'variacaoReceitas' | 'variacaoDespesas'>;

export type DashboardComparativoMensal = Omit<ApiContract<Api.DashboardComparativoMensalResponse>, 'itens'> & {
  itens: DashboardComparativoMensalItem[];
};

export type DashboardResultadoMes = ApiContract<Api.DashboardResultadoMesResponse>;
export type DashboardResultadoMesTipo = 'receitas' | 'despesas';
export type DashboardResultadoMesItem = ApiContract<Api.DashboardResultadoMesItemResponse>;
export type DashboardResultadoMesComposicao = Omit<ApiContract<Api.DashboardResultadoMesComposicaoResponse>, 'itens'> & {
  itens: DashboardResultadoMesItem[];
};

// Relatórios calculados no backend (/relatorios/*): mesma regra da tela e do MCP (buscar_dashboard).
export type RelatorioDreLinha = ApiContract<Api.RelatorioDreLinhaResponse, 'codigo' | 'percentual'>;
export type RelatorioDre = Omit<ApiContract<Api.RelatorioDreResponse>, 'receitas' | 'despesas'> & {
  receitas: RelatorioDreLinha[];
  despesas: RelatorioDreLinha[];
};
export type RelatorioAlertaSeveridade = 'danger' | 'warning' | 'info';
export type RelatorioAlertaInteligente = Omit<ApiContract<Api.RelatorioAlertaInteligenteResponse, 'valor' | 'quantidade'>, 'severidade'> & {
  severidade: RelatorioAlertaSeveridade;
};
export type RelatorioAlertasInteligentes = Omit<ApiContract<Api.RelatorioAlertasInteligentesResponse>, 'itens'> & {
  itens: RelatorioAlertaInteligente[];
};
export type RelatorioInadimplenciaItem = Omit<ApiContract<Api.RelatorioInadimplenciaItemResponse, 'pessoa'>, 'tipo'> & {
  tipo: 'pagar' | 'receber';
};
export type RelatorioInadimplenciaFaixa = ApiContract<Api.RelatorioInadimplenciaFaixaResponse>;
export type RelatorioInadimplencia = Omit<ApiContract<Api.RelatorioInadimplenciaResponse>, 'itens' | 'faixas'> & {
  faixas: RelatorioInadimplenciaFaixa[];
  itens: RelatorioInadimplenciaItem[];
};
export type RelatorioInadimplenciaFilters = {
  mesReferencia?: string;
  tipo?: Array<'pagar' | 'receber'>;
  search?: string;
  responsavelId?: string;
};
