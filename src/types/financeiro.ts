import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

import type { ListQueryBase, PagedResult } from './api';

export type LancamentoOrigem = Api.LancamentoOrigem;
export type TipoContaVinculada = Api.TipoContaVinculada;

export type ContaVinculadaResumo = Omit<ApiContract<Pick<Api.ContaVinculadaResumo, 'id' | 'tipo' | 'descricao' | 'valorLiquido' | 'statusCodigo' | 'statusNome' | 'dataVencimento'>>, 'tipo'> & {
  tipo: TipoContaVinculada;
};

export type GrupoContaResumo = Omit<ApiContract<Pick<Api.ContaVinculadaResumo, 'id' | 'tipo' | 'descricao' | 'valorLiquido' | 'numeroParcela' | 'quantidadeParcelas' | 'statusCodigo' | 'statusNome' | 'pessoaNome'>>, 'tipo'> & {
  tipo: TipoContaVinculada;
};

export type ReembolsoRecorrenteInfo = ApiContract<Api.ReembolsoRecorrenteInfo, 'recebedorId' | 'recebedorNome'>;

export type GrupoReembolsoInfo = Omit<ApiContract<Api.GrupoReembolsoInfo, 'recorrente' | 'regraRecorrenciaOrigemId', 'recorrente' | 'regraRecorrenciaOrigemId'>, 'contas' | 'recorrente'> & {
  contas: GrupoContaResumo[];
  /** Reembolso recorrente (ligado à recorrência da despesa). */
  recorrente?: ReembolsoRecorrenteInfo | null;
};

export type EscopoPropagacaoReembolso = 'SoEsta' | 'EstaEFuturas';

export type PropagarReembolsoRecorrentePayload = Omit<ApiContract<Api.PropagarReembolsoRecorrenteRequest,
  'valor' | 'pagadorId' | 'recebedorId' | 'formaPagamentoId' | 'contaGerencialId' | 'diaVencimento',
  'valor' | 'pagadorId' | 'recebedorId' | 'formaPagamentoId' | 'contaGerencialId' | 'diaVencimento'>, 'escopo'> & {
  escopo: EscopoPropagacaoReembolso;
};

export type ItemPropagacaoReembolso = ApiContract<Api.ItemPropagacaoReembolso>;

export type PropagacaoReembolsoResponse = Omit<ApiContract<Api.PropagacaoReembolsoResponse>, 'itens'> & {
  itens: ItemPropagacaoReembolso[];
};

export type ItemPreviaAlteracaoRecorrencia = ApiContract<Api.ItemPreviaAlteracaoRecorrencia>;

/** Alcance da edição de uma ocorrência de recorrência ("só esta" / "esta e as futuras"), calculado no backend. */
export type PreviaAlteracaoRecorrenciaResponse = Omit<ApiContract<Api.PreviaAlteracaoRecorrenciaResponse>, 'itens'> & {
  itens: ItemPreviaAlteracaoRecorrencia[];
};

export type GrupoPagadoresInfo = Omit<ApiContract<Api.GrupoPagadoresInfo>, 'contas'> & {
  contas: GrupoContaResumo[];
};

export type CriarReembolsoPayload = Omit<ApiContract<Api.CriarReembolsoContaPagarRequest, 'observacao' | 'recebedorId' | 'aplicarNaRecorrencia', 'recebedorId' | 'aplicarNaRecorrencia'>, 'pagadoresIds' | 'rateios'> & {
  pagadoresIds: string[];
  rateios: RateioPayload[];
};

export type ReembolsoContaResumo = ApiContract<Api.ReembolsoContaResumo, 'recebedorId' | 'recebedorNome' | 'statusContaId', 'recebedorId' | 'recebedorNome' | 'statusContaId'>;

export type CancelarReembolsoResponse = ApiContract<Api.CancelarReembolsoResponse, never,
  'contasPagarCanceladas' | 'contasReceberLiberadas' | 'contasReceberMantidas' | 'recorrente'>;

export type CriarReembolsoResponse = Omit<ApiContract<Api.CriarReembolsoContaPagarResponse, 'regraRecorrenciaId', 'recorrente' | 'regraRecorrenciaId'>, 'contasReceber'> & {
  contasReceber: ReembolsoContaResumo[];
};
/** Com 2+ responsáveis: uma conta por pessoa ou uma conta única com cota por participante. */
export type ModoDivisaoConta = Api.ModoDivisaoConta;

/** Cota de um participante de conta única (resposta de detalhe/listagem). */
export type ParticipanteConta = Omit<ApiContract<Api.ParticipanteContaResponse, 'nome'>, never>;

/** Cota de um participante enviada na atualização de conta única. */
export type ParticipanteContaPayload = ApiContract<Api.ParticipanteContaRequest>;

export type StatusContaCodigo = 'PENDENTE' | 'LIQUIDADA' | 'VENCIDA' | 'CANCELADA' | 'PARCIAL' | 'EM_FATURA' | 'FUTURO';
export type StatusFaturaCodigo = 'ABERTA' | 'PAGA' | 'FECHADA';
export type TipoMovimentacao = Api.TipoMovimentacaoResponse;
export type NaturezaMovimentacao = Api.NaturezaMovimentacaoResponse;
export type TipoPeriodicidadeRecorrencia = Api.TipoPeriodicidadeRecorrencia;
export type TipoDiaRecorrencia = Api.TipoDiaRecorrencia;

export type { ListQueryBase };

export type RateioPayload = ApiContract<Api.RateioRequest>;

/** Correção só da categoria (rateio) de conta a pagar/receber, inclusive liquidada ou em fatura fechada. */
export type AlterarCategoriaPayload = { rateios: RateioPayload[] };

export type RateioDetalhe = ApiContract<Api.RateioResponse, 'contaGerencialCodigo' | 'percentual'>;

export type RecorrenciaDetalhe = Omit<ApiContract<Api.RecorrenciaResponse, 'dataFim' | 'observacao', 'encerrada'>, 'tipoPeriodicidade' | 'tipoDia' | 'contaOrigemTipo'> & {
  tipoPeriodicidade: TipoPeriodicidadeRecorrencia;
  tipoDia: TipoDiaRecorrencia;
  contaOrigemTipo: 'ContaPagar' | 'ContaReceber';
};

export type RecorrenciaListItem = Omit<RecorrenciaDetalhe, 'contaOrigemTipo'> & ApiContract<Pick<Api.RecorrenciaListItemResponse, 'contaOrigemId' | 'descricao' | 'valorLiquido' | 'pessoaNome' | 'pessoaSecundariaNome' | 'pessoaId' | 'pessoaSecundariaId' | 'semResponsavel'>, 'pessoaSecundariaNome' | 'pessoaId' | 'pessoaSecundariaId', 'pessoaId' | 'pessoaSecundariaId' | 'semResponsavel'> & {
  /** Reembolso recorrente ligado a esta recorrência de despesa. */
  reembolsoRecorrente?: ReembolsoRecorrenteInfo | null;
} & Omit<RecorrenciaItemReembolso, 'contaOrigemTipo'> & {
  /** Item de reembolso recorrente (receita ligada à despesa de origem) além de ContaPagar/ContaReceber. */
  contaOrigemTipo: RecorrenciaDetalhe['contaOrigemTipo'] | 'ReembolsoRecorrente';
};

type RecorrenciaItemReembolso = ApiContract<
  Pick<Api.RecorrenciaListItemResponse, 'contaOrigemTipo' | 'grupoReembolsoId' | 'recorrenciaDespesaId' | 'recorrenciaDespesaDescricao'>,
  'grupoReembolsoId' | 'recorrenciaDespesaId' | 'recorrenciaDespesaDescricao',
  'grupoReembolsoId' | 'recorrenciaDespesaId' | 'recorrenciaDespesaDescricao'
>;

export type OcorrenciaReembolsoRecorrente = ApiContract<Api.OcorrenciaReembolsoRecorrenteResponse, 'recebedorNome'>;

export type ReembolsoRecorrenteDetalhe = Omit<ApiContract<Api.ReembolsoRecorrenteDetalheResponse,
  'dataInicio' | 'dataFim' | 'proximaContaEmAbertoId'>, 'modelo' | 'ocorrencias'> & {
  modelo: ReembolsoRecorrenteInfo;
  ocorrencias: OcorrenciaReembolsoRecorrente[];
};

export type ContaFinanceiraListSummary = ApiContract<Api.ContaPagarListSummaryResponse>;

export type MovimentacaoListSummary = ApiContract<Api.MovimentacaoListSummaryResponse>;

export type RecorrenciaListSummary = ApiContract<Api.RecorrenciaListSummaryResponse>;

export type RecorrenciaListResponse = Omit<ApiContract<Pick<Api.RecorrenciaListResponse, 'items' | 'summary' | 'totalItems' | 'page' | 'pageSize'>, never, 'totalItems' | 'page' | 'pageSize'>, 'items' | 'summary'> & {
  items: RecorrenciaListItem[];
  summary: RecorrenciaListSummary;
};

export type RecorrenciaFilters = ListQueryBase & {
  ativa?: boolean;
  tipo?: 'Receber' | 'Pagar';
  dataReferenciaInicial?: string;
  dataReferenciaFinal?: string;
};

export type RecorrenciaPayload = Omit<ApiContract<Api.RecorrenciaConfigRequest, 'dataInicio' | 'dataFim' | 'observacao'>, 'tipoPeriodicidade' | 'tipoDia'> & {
  tipoPeriodicidade: TipoPeriodicidadeRecorrencia;
  tipoDia: TipoDiaRecorrencia;
};

export type ContaPagarResumo = Omit<ApiContract<Api.ContaPagarResumoResponse, 'numeroDocumento' | 'pagadorNome' | 'dataLiquidacao' | 'valorPago' | 'grupoParcelamentoId' | 'cartaoId' | 'faturaCartaoId' | 'planoId'>, 'statusCodigo' | 'contaVinculadaId' | 'participantes' | 'pagamento'> & {
  statusCodigo: StatusContaCodigo;
  contaVinculadaId?: string | null;
  participantes?: ParticipanteConta[] | null;
  /** Código de pagamento da conta e o efetivo (da conta ou a chave Pix padrão do recebedor). */
  pagamento?: Api.CodigoPagamentoResponse | null;
};

export type ContaPagarDetalhe = Omit<ApiContract<Api.ContaPagarDetalheResponse, 'numeroDocumento' | 'pagadorId' | 'pagadorNome' | 'dataLiquidacao' | 'dataCompra' | 'cartaoId' | 'cartaoNome' | 'contaBancariaId' | 'contaBancariaNome' | 'valorPago' | 'grupoParcelamentoId' | 'origemCompraPlanejadaId' | 'observacao' | 'competenciaFaturaCartao' | 'dataFechamentoFaturaCartao' | 'dataVencimentoFaturaCartao' | 'grupoReembolsoId' | 'grupoPagadoresId', 'grupoReembolsoId' | 'grupoPagadoresId'>, 'statusCodigo' | 'origem' | 'recorrencia' | 'statusFaturaCartao' | 'rateios' | 'contaVinculada' | 'grupoReembolso' | 'grupoPagadores' | 'participantes' | 'pagamento'> & {
  /** Código de pagamento da conta e o efetivo (da conta ou a chave Pix padrão do recebedor). */
  pagamento?: Api.CodigoPagamentoResponse | null;
  statusCodigo: StatusContaCodigo;
  origem: LancamentoOrigem;
  recorrencia: RecorrenciaDetalhe | null;
  statusFaturaCartao: StatusFaturaCodigo | null;
  rateios: RateioDetalhe[];
  contaVinculada: ContaVinculadaResumo | null;
  grupoReembolso?: GrupoReembolsoInfo | null;
  grupoPagadores?: GrupoPagadoresInfo | null;
  /** Conta única: cotas de cada participante (vazio quando não é conta única). */
  participantes?: ParticipanteConta[] | null;
};

export type ContaPagarPayload = Omit<ApiContract<Pick<Api.CriarContaPagarRequest, 'origemCompraPlanejadaId' | 'numeroDocumento' | 'dataEmissao' | 'pagadorId' | 'recebedorId' | 'dataVencimento' | 'formaPagamentoId' | 'cartaoId' | 'contaBancariaId' | 'dataLiquidacao' | 'dataCompra' | 'valorOriginal' | 'valorDesconto' | 'valorJuros' | 'valorMulta' | 'quantidadeParcelas' | 'descricao' | 'observacao' | 'rateios' | 'recorrencia' | 'forcarProximaFatura' | 'contaVinculadaOrigemId' | 'pagadoresAdicionaisIds'>, 'origemCompraPlanejadaId' | 'numeroDocumento' | 'cartaoId' | 'contaBancariaId' | 'dataLiquidacao' | 'dataCompra' | 'observacao' | 'contaVinculadaOrigemId', 'forcarProximaFatura' | 'contaVinculadaOrigemId'>, 'rateios' | 'recorrencia' | 'pagadoresAdicionaisIds'> & {
  rateios: RateioPayload[];
  recorrencia: RecorrenciaPayload | null;
  pagadoresAdicionaisIds?: string[];
  valoresPorPagador?: number[];
  /** Enviado sempre que há 2+ responsáveis. */
  modoDivisao?: ModoDivisaoConta;
  /** Só na atualização: substitui as cotas de uma conta única (lista vazia remove a divisão). */
  participantes?: ParticipanteContaPayload[];
  /** Só na atualização (`AtualizarContaPagarRequest`): aplica a edição também à conta vinculada, na mesma transação (ARQ-02). */
  propagarParaVinculada?: boolean;
  /** Pix/boleto. Na criação, nulo = sem código; na atualização, "" remove e nulo mantém. */
  codigoPagamento?: string | null;
  /** Só na criação: confirma o aviso de possível duplicata (409 CONTA_DUPLICADA). */
  criarMesmoAssim?: boolean;
};

export type ContaPagarFilters = ListQueryBase & {
  numeroDocumento?: string;
  descricao?: string;
  recebedorId?: string;
  recebedorIds?: string[];
  formaPagamentoId?: string;
  formaPagamentoIds?: string[];
  pagadorIds?: string[];
  statusCodigo?: StatusContaCodigo | StatusContaCodigo[];
  statusCodigos?: StatusContaCodigo[];
  dataEmissaoInicial?: string;
  dataEmissaoFinal?: string;
  dataInicial?: string;
  dataFinal?: string;
  valorMinimo?: number;
  valorMaximo?: number;
  ehRecorrente?: boolean;
};

export type ContaReceberResumo = Omit<ApiContract<Api.ContaReceberResumoResponse, 'numeroDocumento' | 'pagadorNome' | 'dataLiquidacao' | 'valorPago' | 'grupoParcelamentoId'>, 'statusCodigo' | 'contaVinculadaId' | 'participantes'> & {
  statusCodigo: StatusContaCodigo;
  contaVinculadaId?: string | null;
  participantes?: ParticipanteConta[] | null;
};

export type ContaReceberDetalhe = Omit<ApiContract<Api.ContaReceberDetalheResponse, 'numeroDocumento' | 'pagadorId' | 'pagadorNome' | 'dataLiquidacao' | 'cartaoId' | 'cartaoNome' | 'contaBancariaId' | 'contaBancariaNome' | 'valorPago' | 'grupoParcelamentoId' | 'observacao' | 'grupoReembolsoId' | 'grupoRecebedoresId', 'grupoReembolsoId' | 'grupoRecebedoresId'>, 'statusCodigo' | 'origem' | 'recorrencia' | 'rateios' | 'contaVinculada' | 'grupoReembolso' | 'grupoRecebedores' | 'participantes'> & {
  statusCodigo: StatusContaCodigo;
  origem: LancamentoOrigem;
  recorrencia: RecorrenciaDetalhe | null;
  rateios: RateioDetalhe[];
  contaVinculada: ContaVinculadaResumo | null;
  grupoReembolso?: GrupoReembolsoInfo | null;
  grupoRecebedores?: GrupoPagadoresInfo | null;
  /** Conta única: cotas de cada participante (vazio quando não é conta única). */
  participantes?: ParticipanteConta[] | null;
};

export type ContaReceberPayload = Omit<ApiContract<Pick<Api.CriarContaReceberRequest, 'numeroDocumento' | 'dataEmissao' | 'pagadorId' | 'dataVencimento' | 'formaPagamentoId' | 'cartaoId' | 'contaBancariaId' | 'dataLiquidacao' | 'valorOriginal' | 'valorDesconto' | 'valorJuros' | 'valorMulta' | 'quantidadeParcelas' | 'descricao' | 'observacao' | 'rateios' | 'recorrencia' | 'contaVinculadaOrigemId' | 'pagadoresAdicionaisIds'>, 'numeroDocumento' | 'cartaoId' | 'contaBancariaId' | 'dataLiquidacao' | 'observacao' | 'contaVinculadaOrigemId', 'contaVinculadaOrigemId'>, 'rateios' | 'recorrencia' | 'pagadoresAdicionaisIds'> & {
  /** Quem recebe o valor (opcional no contrato `CriarContaReceberRequest`). */
  recebedorId?: string | null;
  /** Só na criação: confirma o aviso de possível duplicata (409 CONTA_DUPLICADA). */
  criarMesmoAssim?: boolean;
  rateios: RateioPayload[];
  recorrencia: RecorrenciaPayload | null;
  pagadoresAdicionaisIds?: string[];
  valoresPorPagador?: number[];
  /** Enviado sempre que há 2+ responsáveis. */
  modoDivisao?: ModoDivisaoConta;
  /** Só na atualização: substitui as cotas de uma conta única (lista vazia remove a divisão). */
  participantes?: ParticipanteContaPayload[];
  /** Só na atualização (`AtualizarContaReceberRequest`): aplica a edição também à conta vinculada (ARQ-02). */
  propagarParaVinculada?: boolean;
};

export type ContaReceberFilters = ListQueryBase & {
  numeroDocumento?: string;
  descricao?: string;
  pagadorId?: string;
  pagadorIds?: string[];
  formaPagamentoId?: string;
  formaPagamentoIds?: string[];
  recebedorIds?: string[];
  statusCodigo?: StatusContaCodigo | StatusContaCodigo[];
  statusCodigos?: StatusContaCodigo[];
  dataEmissaoInicial?: string;
  dataEmissaoFinal?: string;
  dataInicial?: string;
  dataFinal?: string;
  valorMinimo?: number;
  valorMaximo?: number;
  ehRecorrente?: boolean;
};

export type MeioPagamentoLiquidacaoPayload = ApiContract<Api.MeioPagamentoLiquidacaoRequest, never, 'formaPagamentoId'>;

export type LiquidacaoPayload = {
  valorLiquidacao: number;
  dataLiquidacao: string;
  contaBancariaId: string;
  formaPagamentoId?: string;
  atualizarValorConta: boolean;
  atualizarRecorrencia: boolean;
  cancelarValorRestante: boolean;
  meiosPagamento?: MeioPagamentoLiquidacaoPayload[];
};

export type LiquidacaoLotePayload = ApiContract<Api.LiquidarContasLoteRequest, never, 'formaPagamentoId'> & { ids: string[] };

export type LiquidacaoLoteItem = ApiContract<Api.LiquidacaoLoteItemResponse, 'statusCodigo' | 'valorLiquidado' | 'erro'>;

export type LiquidacaoLoteResultado = Omit<ApiContract<Api.LiquidacaoLoteResponse>, 'itens'> & { itens: LiquidacaoLoteItem[] };

export type ConfiguracaoRecorrencia = ApiContract<Api.ConfiguracaoRecorrenciaResponse, 'ocorrenciasGeradas'>;

export type AtualizarConfiguracaoRecorrenciaPayload = ApiContract<Api.AtualizarConfiguracaoRecorrenciaRequest>;

export type CancelarContaPagarPayload = ApiContract<Api.CancelarContaPagarRequest, 'cancelarPlanejamentoRelacionado' | 'pausarRecorrenciaRelacionada' | 'cancelarParcelasFuturas' | 'cancelarContaVinculada', 'cancelarPlanejamentoRelacionado' | 'pausarRecorrenciaRelacionada' | 'cancelarParcelasFuturas' | 'cancelarContaVinculada'>;

export type CancelarContaReceberPayload = ApiContract<Api.CancelarContaReceberRequest, 'pausarRecorrenciaRelacionada' | 'cancelarParcelasFuturas' | 'cancelarContaVinculada', 'pausarRecorrenciaRelacionada' | 'cancelarParcelasFuturas' | 'cancelarContaVinculada'>;

export type GerarOcorrenciasPayload = {
  ateData: string;
};

export type EncerrarRecorrenciaPayload = ApiContract<Api.EncerrarRecorrenciaRequest>;

export type MovimentacaoResumo = Omit<ApiContract<Api.MovimentacaoResumoResponse, 'contaBancariaId' | 'contaBancariaNome' | 'contaPagarId' | 'contaReceberId' | 'faturaCartaoId' | 'observacao' | 'responsavelNome' | 'responsavelId' | 'transferenciaId', 'responsavelId' | 'transferenciaId'>, 'tipo' | 'natureza'> & {
  tipo: TipoMovimentacao;
  natureza: NaturezaMovimentacao;
};

export type MovimentacaoDetalhe = MovimentacaoResumo &
  ApiContract<
    Pick<Api.MovimentacaoDetalheResponse, 'createdAtUtc' | 'updatedAtUtc' | 'podeEditar' | 'contaBancariaOrigemId' | 'contaBancariaOrigemNome' | 'contaBancariaDestinoId' | 'contaBancariaDestinoNome' | 'movimentacaoVinculadaId' | 'movimentacaoVinculadaContaBancariaNome'>,
    'contaBancariaOrigemId' | 'contaBancariaOrigemNome' | 'contaBancariaDestinoId' | 'contaBancariaDestinoNome' | 'movimentacaoVinculadaId' | 'movimentacaoVinculadaContaBancariaNome',
    'podeEditar' | 'contaBancariaOrigemId' | 'contaBancariaOrigemNome' | 'contaBancariaDestinoId' | 'contaBancariaDestinoNome' | 'movimentacaoVinculadaId' | 'movimentacaoVinculadaContaBancariaNome'
  > & { movimentacaoVinculadaTipo?: TipoMovimentacao | null };

export type EditarTransferenciaPayload = ApiContract<Api.EditarTransferenciaRequest, 'observacao'>;

export type MovimentacaoFilters = ListQueryBase & {
  contaBancariaId?: string;
  contaBancariaIds?: string[];
  responsavelIds?: string[];
  pessoaIds?: string[];
  statusCodigo?: string;
  tipo?: TipoMovimentacao;
  natureza?: NaturezaMovimentacao;
  dataInicial?: string;
  dataFinal?: string;
};

// valorTotal é o valor da fatura (o total do documento importado, quando há); valorConferido é a soma dos
// lançamentos. Os dois campos novos são opcionais para respostas antigas.
export type FaturaResumo = Omit<ApiContract<Api.FaturaResumoResponse, 'dataPagamento' | 'valorDocumento' | 'codigoPagamento' | 'tipoCodigoPagamento' | 'tipoCodigoPagamentoDescricao' | 'contaPagarFaturaId', 'valorConferido' | 'valorDocumento' | 'codigoPagamento' | 'tipoCodigoPagamento' | 'tipoCodigoPagamentoDescricao' | 'contaPagarFaturaId'>, 'statusCodigo'> & {
  statusCodigo: StatusFaturaCodigo;
};

export type FaturaAgrupamentoResumo = ApiContract<Api.FaturaAgrupamentoResumoResponse>;

export type FaturaListSummary = Omit<ApiContract<Api.FaturaListSummaryResponse>, 'porCartao' | 'porCompetencia'> & {
  porCartao: FaturaAgrupamentoResumo[];
  porCompetencia: FaturaAgrupamentoResumo[];
};

export type FaturaItem = ApiContract<
  Api.FaturaItemResponse,
  'pagadorNome' | 'reembolsoContaReceberIds' | 'reembolsoContaReceberId' | 'recebedorId' | 'pagadorId',
  'ehEstorno' | 'gerouReembolso' | 'reembolsoContaReceberIds' | 'reembolsoContaReceberId' | 'ehRecorrente' | 'recebedorId' | 'pagadorId'
>;

export type FaturaDetalhe = FaturaResumo & ApiContract<Pick<Api.FaturaDetalheResponse, 'contaBancariaPagamentoId' | 'contaBancariaPagamentoNome' | 'observacao' | 'createdAtUtc' | 'updatedAtUtc'>, 'contaBancariaPagamentoId' | 'contaBancariaPagamentoNome' | 'observacao'> & {
  itens: FaturaItem[];
};

export type FaturaFilters = ListQueryBase & {
  cartaoId?: string | string[];
  cartaoIds?: string[];
  competencia?: string;
  competencias?: string[];
  statusCodigo?: StatusFaturaCodigo | StatusFaturaCodigo[];
  statusCodigos?: StatusFaturaCodigo[];
  dataVencimentoInicial?: string;
  dataVencimentoFinal?: string;
  dataFechamentoInicial?: string;
  dataFechamentoFinal?: string;
};

export type PagarFaturaPayload = ApiContract<Api.PagarFaturaRequest, 'observacao'>;

export type PagedFinanceiro<T, TSummary = unknown> = PagedResult<T, TSummary>;

export type TransferenciaResumo = ApiContract<Api.TransferenciaResumoResponse, 'descricao'>;

export type TransferenciaPayload = ApiContract<Api.CriarTransferenciaRequest, never, 'descricao'>;

export type TransferenciaFilters = {
  page: number;
  pageSize: number;
  contaBancariaOrigemId?: string;
  contaBancariaDestinoId?: string;
  dataInicial?: string;
  dataFinal?: string;
  cancelada?: boolean;
};

export type AlteracaoCampo = ApiContract<Api.AlteracaoCampoResponse, 'antes' | 'depois'>;

export type HistoricoEntrada = Omit<ApiContract<Api.HistoricoEntradaResponse, 'regraRecorrenciaId', 'regraRecorrenciaId'>, 'alteracoes'> & {
  alteracoes: AlteracaoCampo[];
};
