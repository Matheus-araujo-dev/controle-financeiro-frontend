export type TipoPeriodicidadeRecorrencia = "Mensal";

export type TipoOrigemImportacaoWhatsappRequest =
  | "Texto"
  | "Imagem"
  | "Pdf"
  | "Arquivo";

export type TipoMovimentacaoResponse = "Entrada" | "Saida";

export type TipoInvestimento =
  | "RendaFixa"
  | "RendaVariavel"
  | "FundoImobiliario"
  | "Criptomoeda"
  | "Outro";

export type TipoDiaRecorrencia = "DiaFixo" | "DiaUtil";

export type TipoContaVinculada = "Pagar" | "Receber";

export type SortDirection = "Asc" | "Desc";

export type PessoaTipo = "Fisica" | "Juridica";

export type PessoaStatus = "Cadastrada" | "Avulsa" | "Arquivada";

export type PessoaChavePixTipo = "CpfCnpj" | "Email" | "Telefone" | "Aleatoria";

export type NaturezaMovimentacaoResponse =
  | "Prevista"
  | "Realizada"
  | "Economica";

export type ModoDivisaoConta = "ContaPorPessoa" | "ContaUnica";

export type LiquidezInvestimento = "Diaria" | "Vencimento" | "Iliquido";

export type LancamentoOrigem =
  | "Manual"
  | "Recorrencia"
  | "Importacao"
  | "AgenteIA"
  | "Plano";

export type FormaPagamentoTipo =
  | "Dinheiro"
  | "Pix"
  | "Boleto"
  | "Transferencia"
  | "Debito"
  | "Credito"
  | "Outro";

export type DashboardFluxoCaixaVisao = "Caixa" | "Economica";

export type DashboardCentralPrevisaoStatus =
  | "Realizado"
  | "Previsto"
  | "Substituido";

export type DashboardCentralPrevisaoOrigem =
  | "Recorrencia"
  | "Parcela"
  | "CompraRecorrenteImportada"
  | "CompraPlanejada"
  | "ContaFuturaGerada";

export type ContaGerencialTipo = "Receita" | "Despesa";

export interface AgentFileOutputDto {
  nome?: string | null;
  mimeType?: string | null;
  url?: string | null;
  /** @format int64 */
  tamanhoBytes?: number;
}

export interface AgenteCategorizacaoItem {
  descricao?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  contaGerencialDescricao?: string | null;
  /** @format double */
  confianca?: number;
}

export interface AgenteCategorizarRequest {
  descricoes?: string[] | null;
}

export interface AgenteCategorizarResponse {
  itens?: AgenteCategorizacaoItem[] | null;
}

export interface AgenteInsight {
  tipo?: string | null;
  mensagem?: string | null;
  valor?: string | null;
}

export interface AgenteInsightsRequest {
  mesReferencia?: string | null;
}

export interface AgenteInsightsResponse {
  insights?: AgenteInsight[] | null;
  /** @format int32 */
  tokensUsados?: number;
}

export interface AgentePerguntarRequest {
  mensagem?: string | null;
  /** @format uuid */
  conversaId?: string | null;
}

export interface AgentePerguntarResponse {
  resposta?: string | null;
  /** @format uuid */
  conversaId?: string;
  /** @format int32 */
  tokensUsados?: number;
  arquivos?: AgentFileOutputDto[] | null;
}

export interface AlertaAtivoResponse {
  tipo?: string | null;
  chave?: string | null;
  titulo?: string | null;
  mensagem?: string | null;
  /** @format date */
  data?: string | null;
  /** @format double */
  valor?: number | null;
  severidade?: string | null;
  link?: string | null;
}

export interface AlteracaoCampoResponse {
  campo?: string | null;
  antes?: string | null;
  depois?: string | null;
}

export interface AlterarCategoriaLancamentoRequest {
  rateios?: RateioRequest[] | null;
}

export interface AlterarPapelMembroRequest {
  papel?: string | null;
}

export interface AmbiguidadeImportacaoResponse {
  motivo?: string | null;
  mensagem?: string | null;
  finaisNoArquivo?: string[] | null;
  cartoes?: CartaoImportacaoResponse[] | null;
}

export interface AnalisarCodigoPagamentoRequest {
  codigo?: string | null;
}

export interface AnexoResponse {
  /** @format uuid */
  id?: string;
  nomeArquivo?: string | null;
  mimeType?: string | null;
  /** @format int64 */
  tamanhoBytes?: number;
  origem?: string | null;
  /** @format date-time */
  criadoEmUtc?: string;
  urlConteudo?: string | null;
}

export interface ApiErrorResponse {
  code?: string | null;
  message?: string | null;
  errors?: Record<string, string[]>;
  traceId?: string | null;
}

export interface ApiKeyCriadaResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  keyPrefix?: string | null;
  key?: string | null;
  /** @format uuid */
  familiaId?: string;
  papel?: string | null;
  /** @format date-time */
  expiraEmUtc?: string | null;
  /** @format date-time */
  criadoEmUtc?: string;
  escopo?: string | null;
  /** @format uuid */
  usuarioId?: string | null;
}

export interface ApiKeyResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  keyPrefix?: string | null;
  /** @format uuid */
  familiaId?: string;
  papel?: string | null;
  ativo?: boolean;
  /** @format date-time */
  expiraEmUtc?: string | null;
  /** @format date-time */
  ultimoUsoEmUtc?: string | null;
  /** @format date-time */
  criadoEmUtc?: string;
  escopo?: string | null;
  /** @format uuid */
  usuarioId?: string | null;
  usuarioNome?: string | null;
}

export interface AprovarImportacaoWhatsappRequest {
  /** @format uuid */
  recebedorFaturaId?: string | null;
  /** @format uuid */
  pagadorFaturaId?: string | null;
  cartaoIds?: string[] | null;
}

export interface AtualizarCartaoRequest {
  nome?: string | null;
  bandeira?: string | null;
  numeroFinal?: string | null;
  /** @format int32 */
  diaFechamentoFatura?: number;
  /** @format int32 */
  diaVencimentoFatura?: number;
  /** @format uuid */
  contaBancariaPagamentoPadraoId?: string | null;
  /** @format double */
  limiteCredito?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format uuid */
  recebedorPadraoFaturaId?: string | null;
  /** @format uuid */
  formaPagamentoPadraoFaturaId?: string | null;
  /** @format uuid */
  pagadorPadraoId?: string | null;
}

export interface AtualizarCompraPlanejadaRequest {
  titulo?: string | null;
  descricao?: string | null;
  /** @format double */
  valorEstimado?: number;
  /** @format date */
  dataDesejada?: string | null;
  prioridade?: string | null;
  status?: string | null;
  parcelavel?: boolean;
  /** @format int32 */
  quantidadeParcelasDesejada?: number | null;
  /** @format uuid */
  contaGerencialId?: string;
  /** @format uuid */
  pagadorId?: string;
  link?: string | null;
  observacao?: string | null;
}

export interface AtualizarConfiguracaoRecorrenciaRequest {
  /** @format int32 */
  mesesAFrente?: number;
  gerarTodas?: boolean;
}

export interface AtualizarContaBancariaRequest {
  nome?: string | null;
  banco?: string | null;
  agencia?: string | null;
  numeroConta?: string | null;
  tipoConta?: string | null;
  /** @format double */
  saldoInicial?: number;
  /** @format date */
  dataSaldoInicial?: string;
  /** @format double */
  limiteCartoesCompartilhado?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format uuid */
  responsavelPessoaId?: string | null;
}

export interface AtualizarContaGerencialRequest {
  codigo?: string | null;
  descricao?: string | null;
  tipo?: ContaGerencialTipo;
  /** @format uuid */
  contaPaiId?: string | null;
  /** @format uuid */
  membroPadraoId?: string | null;
  ativo?: boolean;
  ehPadraoRecebimentoFaturaCartao?: boolean;
  /** @format uuid */
  contaGerencialContrariaId?: string | null;
}

export interface AtualizarContaPagarRequest {
  /** @format uuid */
  id?: string;
  numeroDocumento?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  recebedorId?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format uuid */
  cartaoId?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format double */
  valorOriginal?: number;
  /** @format double */
  valorDesconto?: number;
  /** @format double */
  valorJuros?: number;
  /** @format double */
  valorMulta?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
  recorrencia?: RecorrenciaConfigRequest;
  atualizarParcelasFuturas?: boolean;
  /** @format date */
  dataCompra?: string | null;
  forcarProximaFatura?: boolean;
  propagarParaVinculada?: boolean;
  participantes?: ParticipanteContaRequest[] | null;
  codigoPagamento?: string | null;
}

export interface AtualizarContaReceberRequest {
  /** @format uuid */
  id?: string;
  numeroDocumento?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  pagadorId?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format uuid */
  cartaoId?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format double */
  valorOriginal?: number;
  /** @format double */
  valorDesconto?: number;
  /** @format double */
  valorJuros?: number;
  /** @format double */
  valorMulta?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
  recorrencia?: RecorrenciaConfigRequest;
  atualizarParcelasFuturas?: boolean;
  propagarParaVinculada?: boolean;
  participantes?: ParticipanteContaRequest[] | null;
}

export interface AtualizarFormaPagamentoRequest {
  nome?: string | null;
  tipo?: FormaPagamentoTipo;
  ehCartao?: boolean;
  baixarAutomaticamente?: boolean;
  ativo?: boolean;
}

export interface AtualizarInvestimentoRequest {
  nome?: string | null;
  emissor?: string | null;
  tipo?: TipoInvestimento;
  liquidez?: LiquidezInvestimento;
  /** @format date */
  dataVencimento?: string | null;
  /** @format double */
  taxaAnual?: number | null;
}

export interface AtualizarPessoaRequest {
  nome?: string | null;
  tipoPessoa?: PessoaTipo;
  cpfCnpj?: string | null;
  email?: string | null;
  telefone?: string | null;
  observacao?: string | null;
  chavesPix?: PessoaChavePixRequest[] | null;
  ehPagador?: boolean;
  ehRecebedor?: boolean;
  /** @format uuid */
  contaGerencialDespesaId?: string | null;
  /** @format uuid */
  contaGerencialReceitaId?: string | null;
}

export interface AtualizarPlanoRequest {
  nome?: string | null;
  descricao?: string | null;
  /** @format double */
  valorMensal?: number;
  /** @format int32 */
  numParcelas?: number;
  /** @format uuid */
  formaPagamentoId?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
}

export interface AtualizarValorAtualRequest {
  /** @format double */
  valorAtual?: number;
}

export interface AuditoriaAutorResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  tipo?: string | null;
}

export interface AuditoriaEntradaResponse {
  /** @format uuid */
  id?: string;
  tipoEntidade?: string | null;
  tipoEntidadeRotulo?: string | null;
  /** @format uuid */
  entidadeId?: string;
  entidadeDescricao?: string | null;
  entidadeExcluida?: boolean;
  acao?: string | null;
  realizadoPor?: string | null;
  origem?: string | null;
  origemRotulo?: string | null;
  /** @format date-time */
  ocorreuEmUtc?: string;
  alteracoes?: AlteracaoCampoResponse[] | null;
  /** @format uuid */
  regraRecorrenciaId?: string | null;
}

export interface AuditoriaListResponse {
  items?: AuditoriaEntradaResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface AuditoriaOpcaoResponse {
  codigo?: string | null;
  rotulo?: string | null;
}

export interface AuditoriaOpcoesResponse {
  tiposEntidade?: AuditoriaOpcaoResponse[] | null;
  origens?: AuditoriaOpcaoResponse[] | null;
  acoes?: AuditoriaOpcaoResponse[] | null;
  autores?: AuditoriaAutorResponse[] | null;
}

export interface AuthTokenResponse {
  accessToken?: string | null;
  /** @format date-time */
  expiresAtUtc?: string;
  refreshToken?: string | null;
  usuario?: UsuarioAutenticadoResponse;
}

export interface BootstrapEchoRequest {
  /**
   * @minLength 1
   * @maxLength 60
   */
  name: string;
}

export interface BootstrapEchoResponse {
  normalizedName?: string | null;
  /** @format int32 */
  length?: number;
}

export interface BootstrapModuleItemResponse {
  code?: string | null;
  name?: string | null;
  route?: string | null;
  /** @format int32 */
  phase?: number;
}

export interface BootstrapModuleItemResponsePagedResult {
  items?: BootstrapModuleItemResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface BootstrapStatusResponse {
  applicationName?: string | null;
  apiVersion?: string | null;
  traceId?: string | null;
  /** @format date-time */
  generatedAtUtc?: string;
}

export interface CampoManual {
  nome?: string | null;
  tipo?: string | null;
  obrigatorio?: boolean;
  valores?: string[] | null;
  descricao?: string | null;
  padrao?: string | null;
  itens?: CampoManual[] | null;
}

export interface CancelarContaPagarRequest {
  cancelarPlanejamentoRelacionado?: boolean | null;
  pausarRecorrenciaRelacionada?: boolean | null;
  cancelarParcelasFuturas?: boolean | null;
  cancelarContaVinculada?: boolean | null;
}

export interface CancelarContaReceberRequest {
  pausarRecorrenciaRelacionada?: boolean | null;
  cancelarParcelasFuturas?: boolean | null;
  cancelarContaVinculada?: boolean | null;
}

export interface CancelarReembolsoResponse {
  /** @format uuid */
  grupoReembolsoId?: string;
  /** @format int32 */
  contasReceberCanceladas?: number;
  /** @format int32 */
  contasPagarLiberadas?: number;
  /** @format int32 */
  contasPagarCanceladas?: number;
  /** @format int32 */
  contasReceberLiberadas?: number;
  /** @format int32 */
  contasReceberMantidas?: number;
  recorrente?: boolean;
}

export interface CandidatoConciliacaoResponse {
  /** @format uuid */
  contaId?: string;
  /** @format double */
  diferenca?: number;
  /** @format int32 */
  pontos?: number;
  motivo?: string | null;
  correspondenciaClara?: boolean;
  parcelamentoDivergente?: boolean;
}

export interface CartaoDetalheResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  bandeira?: string | null;
  numeroFinal?: string | null;
  /** @format int32 */
  diaFechamentoFatura?: number;
  /** @format int32 */
  diaVencimentoFatura?: number;
  /** @format uuid */
  contaBancariaPagamentoPadraoId?: string | null;
  /** @format double */
  limiteCredito?: number | null;
  usaLimiteCompartilhado?: boolean;
  /** @format double */
  limiteEfetivo?: number | null;
  /** @format double */
  limiteComprometido?: number;
  /** @format double */
  limiteDisponivel?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  /** @format uuid */
  recebedorPadraoFaturaId?: string | null;
  /** @format uuid */
  formaPagamentoPadraoFaturaId?: string | null;
  /** @format uuid */
  pagadorPadraoId?: string | null;
}

export interface CartaoImportacaoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  bandeira?: string | null;
  numeroFinal?: string | null;
  /** @format uuid */
  pagadorPadraoId?: string | null;
}

export interface CartaoResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  bandeira?: string | null;
  numeroFinal?: string | null;
  /** @format int32 */
  diaFechamentoFatura?: number;
  /** @format int32 */
  diaVencimentoFatura?: number;
  /** @format uuid */
  contaBancariaPagamentoPadraoId?: string | null;
  /** @format double */
  limiteCredito?: number | null;
  usaLimiteCompartilhado?: boolean;
  /** @format double */
  limiteEfetivo?: number | null;
  /** @format double */
  limiteComprometido?: number;
  /** @format double */
  limiteDisponivel?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format uuid */
  recebedorPadraoFaturaId?: string | null;
  /** @format uuid */
  formaPagamentoPadraoFaturaId?: string | null;
  /** @format uuid */
  pagadorPadraoId?: string | null;
}

export interface CartaoResumoResponsePagedResult {
  items?: CartaoResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface CodigoPagamentoAnaliseResponse {
  valido?: boolean;
  codigo?: string | null;
  tipo?: string | null;
  tipoDescricao?: string | null;
  /** @format double */
  valor?: number | null;
  /** @format date */
  vencimento?: string | null;
  nomeRecebedor?: string | null;
  erro?: string | null;
}

export interface CodigoPagamentoCandidatoResponse {
  codigo?: string | null;
  tipo?: string | null;
  tipoDescricao?: string | null;
  /** @format double */
  valor?: number | null;
  /** @format date */
  vencimento?: string | null;
  nomeRecebedor?: string | null;
  fonte?: string | null;
  /** @format int32 */
  pagina?: number | null;
}

export interface CodigoPagamentoCompetenciaRequest {
  competencia?: string | null;
  codigo?: string | null;
}

export interface CodigoPagamentoCompetenciaResponse {
  competencia?: string | null;
  codigo?: string | null;
  tipo?: string | null;
  /** @format uuid */
  contaId?: string | null;
  /** @format date */
  dataVencimento?: string | null;
  /** @format double */
  valor?: number | null;
  statusCodigo?: string | null;
  codigoConta?: string | null;
}

export interface CodigoPagamentoResponse {
  codigo?: string | null;
  tipo?: string | null;
  tipoDescricao?: string | null;
  codigoEfetivo?: string | null;
  tipoEfetivo?: string | null;
  tipoEfetivoDescricao?: string | null;
  origemEfetivo?: string | null;
}

export interface CodigosPagamentoRecorrenciaResponse {
  /** @format uuid */
  recorrenciaId?: string;
  itens?: CodigoPagamentoCompetenciaResponse[] | null;
  /** @format int32 */
  ocorrenciasAtualizadas?: number;
}

export interface CompraPlanejadaDetalheResponse {
  /** @format uuid */
  id?: string;
  titulo?: string | null;
  descricao?: string | null;
  /** @format double */
  valorEstimado?: number;
  /** @format date */
  dataDesejada?: string | null;
  prioridade?: string | null;
  status?: string | null;
  parcelavel?: boolean;
  /** @format int32 */
  quantidadeParcelasDesejada?: number | null;
  /** @format uuid */
  contaGerencialId?: string;
  contaGerencialDescricao?: string | null;
  /** @format uuid */
  pagadorId?: string;
  pagadorNome?: string | null;
  link?: string | null;
  observacao?: string | null;
  /** @format uuid */
  contaPagarGeradaId?: string | null;
  /** @format date-time */
  convertidaEmContaPagarEmUtc?: string | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
}

export interface CompraPlanejadaListResponse {
  items?: CompraPlanejadaResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: CompraPlanejadaListSummaryResponse;
}

export interface CompraPlanejadaListSummaryResponse {
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  valorTotalEstimado?: number;
}

export interface CompraPlanejadaResumoResponse {
  /** @format uuid */
  id?: string;
  titulo?: string | null;
  /** @format double */
  valorEstimado?: number;
  /** @format date */
  dataDesejada?: string | null;
  prioridade?: string | null;
  status?: string | null;
  parcelavel?: boolean;
  /** @format int32 */
  quantidadeParcelasDesejada?: number | null;
  /** @format uuid */
  contaGerencialId?: string;
  contaGerencialDescricao?: string | null;
  /** @format uuid */
  pagadorId?: string;
  pagadorNome?: string | null;
  link?: string | null;
  /** @format uuid */
  contaPagarGeradaId?: string | null;
  /** @format date-time */
  convertidaEmContaPagarEmUtc?: string | null;
}

export interface ConciliacaoDetalheResponse {
  /** @format uuid */
  id?: string;
  nomeArquivo?: string | null;
  formato?: string | null;
  /** @format uuid */
  contaBancariaId?: string;
  /** @format date */
  dataInicio?: string;
  /** @format date */
  dataFim?: string;
  /** @format int32 */
  totalItens?: number;
  /** @format int32 */
  itensConciliados?: number;
  status?: string | null;
  itens?: ItemConciliacaoResponse[] | null;
  /** @format int32 */
  linhasIgnoradas?: number;
}

export interface ConciliacaoFaturaResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  faturaId?: string;
  nomeArquivo?: string | null;
  status?: string | null;
  itens?: ItemFaturaConciliacaoResponse[] | null;
  contasSistema?: ContaConciliacaoResponse[] | null;
  avisoLeitura?: string | null;
  /** @format double */
  totalDocumento?: number | null;
  /** @format uuid */
  cartaoId?: string | null;
  /** @format uuid */
  pagadorPadraoId?: string | null;
  leituraParcial?: boolean;
  /** @format double */
  diferencaLeitura?: number | null;
  leituraParcialAceita?: boolean;
}

export interface ConciliacaoResumoResponse {
  /** @format uuid */
  id?: string;
  nomeArquivo?: string | null;
  formato?: string | null;
  /** @format uuid */
  contaBancariaId?: string;
  /** @format date */
  dataInicio?: string;
  /** @format date */
  dataFim?: string;
  /** @format int32 */
  totalItens?: number;
  /** @format int32 */
  itensConciliados?: number;
  status?: string | null;
  /** @format date-time */
  criadoEmUtc?: string;
  contaBancariaNome?: string | null;
}

export interface ConciliacaoResumoResponsePagedResult {
  items?: ConciliacaoResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface ConciliarItemRequest {
  /** @format uuid */
  movimentacaoId?: string | null;
}

export interface ConfiguracaoLlmResponse {
  provider?: string | null;
  baseUrl?: string | null;
  fastModel?: string | null;
  reasoningModel?: string | null;
  /** @format int32 */
  maxTokens?: number;
  enabled?: boolean;
  temChaveConfigurada?: boolean;
  ultimos4DaChave?: string | null;
  origemConfiguracao?: string | null;
  /** @format int32 */
  solicitacoesMusePendentes?: number;
  /** @format date-time */
  atualizadoEm?: string | null;
  atualizadoPor?: string | null;
}

export interface ConfiguracaoNotificacaoResponse {
  emailAtivo?: boolean;
  emailDestinatario?: string | null;
  emailVencimento?: boolean;
  /** @format int32 */
  emailDiasAntecedencia?: number;
  emailLimiteCategoria?: boolean;
  pushAtivo?: boolean;
  pushVencimento?: boolean;
  /** @format int32 */
  pushDiasAntecedencia?: number;
  pushLimiteCategoria?: boolean;
}

export interface ConfiguracaoRecorrenciaResponse {
  /** @format int32 */
  mesesAFrente?: number;
  gerarTodas?: boolean;
  /** @format int32 */
  mesesPadrao?: number;
  /** @format int32 */
  mesesMinimo?: number;
  /** @format int32 */
  mesesMaximo?: number;
  /** @format int32 */
  mesesTetoGerarTodas?: number;
  /** @format date */
  horizonteAte?: string;
  /** @format date */
  limiteGeracaoManualAte?: string;
  /** @format int32 */
  ocorrenciasGeradas?: number | null;
}

export interface ConflitoMesclagemPessoaResponse {
  tipo?: string | null;
  descricao?: string | null;
  bloqueia?: boolean;
}

export interface ContaBancariaDetalheResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  banco?: string | null;
  agencia?: string | null;
  numeroConta?: string | null;
  tipoConta?: string | null;
  /** @format double */
  saldoInicial?: number;
  /** @format date */
  dataSaldoInicial?: string;
  /** @format double */
  saldoAtual?: number;
  /** @format double */
  limiteCartoesCompartilhado?: number | null;
  /** @format double */
  limiteCartoesComprometido?: number;
  /** @format double */
  limiteCartoesDisponivel?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  /** @format uuid */
  responsavelPessoaId?: string | null;
  responsavelNome?: string | null;
}

export interface ContaBancariaListResponse {
  items?: ContaBancariaResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: ContaBancariaListSummaryResponse;
}

export interface ContaBancariaListSummaryResponse {
  /** @format int32 */
  total?: number;
  /** @format int32 */
  ativas?: number;
  /** @format double */
  saldoTotal?: number;
  /** @format double */
  creditoDisponivel?: number;
}

export interface ContaBancariaResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  banco?: string | null;
  agencia?: string | null;
  numeroConta?: string | null;
  tipoConta?: string | null;
  /** @format double */
  saldoInicial?: number;
  /** @format date */
  dataSaldoInicial?: string;
  /** @format double */
  saldoAtual?: number;
  /** @format double */
  limiteCartoesCompartilhado?: number | null;
  /** @format double */
  limiteCartoesComprometido?: number;
  /** @format double */
  limiteCartoesDisponivel?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format uuid */
  responsavelPessoaId?: string | null;
  responsavelNome?: string | null;
}

export interface ContaConciliacaoResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  dataCompra?: string;
  descricao?: string | null;
  /** @format double */
  valor?: number;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  recebedorId?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format uuid */
  regraRecorrenciaId?: string | null;
  /** @format uuid */
  grupoReembolsoId?: string | null;
  rateios?: RateioConciliacaoResponse[] | null;
}

export interface ContaDuplicadaErrorResponse {
  code?: string | null;
  message?: string | null;
  duplicadas?: ContaDuplicadaResponse[] | null;
  traceId?: string | null;
}

export interface ContaDuplicadaResponse {
  /** @format uuid */
  id?: string;
  descricao?: string | null;
  pessoaNome?: string | null;
  /** @format double */
  valorLiquido?: number;
  /** @format date */
  dataVencimento?: string;
  statusNome?: string | null;
  statusCodigo?: string | null;
}

export interface ContaGerencialDetalheResponse {
  /** @format uuid */
  id?: string;
  codigo?: string | null;
  descricao?: string | null;
  tipo?: ContaGerencialTipo;
  /** @format uuid */
  contaPaiId?: string | null;
  contaPaiDescricao?: string | null;
  /** @format uuid */
  membroPadraoId?: string | null;
  membroPadraoNome?: string | null;
  ativo?: boolean;
  aceitaLancamentos?: boolean;
  ehPadraoRecebimentoFaturaCartao?: boolean;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  /** @format uuid */
  contaGerencialContrariaId?: string | null;
  contaGerencialContrariaNome?: string | null;
}

export interface ContaGerencialResumoResponse {
  /** @format uuid */
  id?: string;
  codigo?: string | null;
  descricao?: string | null;
  tipo?: ContaGerencialTipo;
  /** @format uuid */
  contaPaiId?: string | null;
  contaPaiDescricao?: string | null;
  /** @format uuid */
  membroPadraoId?: string | null;
  membroPadraoNome?: string | null;
  ativo?: boolean;
  aceitaLancamentos?: boolean;
  ehPadraoRecebimentoFaturaCartao?: boolean;
  /** @format uuid */
  contaGerencialContrariaId?: string | null;
  contaGerencialContrariaNome?: string | null;
}

export interface ContaGerencialResumoResponsePagedResult {
  items?: ContaGerencialResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface ContaPagarDetalheResponse {
  /** @format uuid */
  id?: string;
  numeroDocumento?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format uuid */
  pagadorId?: string | null;
  pagadorNome?: string | null;
  /** @format uuid */
  recebedorId?: string;
  recebedorNome?: string | null;
  /** @format date */
  dataVencimento?: string;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format date */
  dataCompra?: string | null;
  /** @format uuid */
  formaPagamentoId?: string;
  formaPagamentoNome?: string | null;
  formaPagamentoEhCartao?: boolean;
  formaPagamentoBaixarAutomaticamente?: boolean;
  /** @format uuid */
  cartaoId?: string | null;
  cartaoNome?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  contaBancariaNome?: string | null;
  /** @format double */
  valorOriginal?: number;
  /** @format double */
  valorDesconto?: number;
  /** @format double */
  valorJuros?: number;
  /** @format double */
  valorMulta?: number;
  /** @format double */
  valorLiquido?: number;
  /** @format double */
  valorPago?: number | null;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format int32 */
  numeroParcela?: number;
  /** @format uuid */
  grupoParcelamentoId?: string | null;
  /** @format uuid */
  origemCompraPlanejadaId?: string | null;
  descricao?: string | null;
  observacao?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  ehRecorrente?: boolean;
  origem?: LancamentoOrigem;
  recorrencia?: RecorrenciaResponse;
  competenciaFaturaCartao?: string | null;
  /** @format date */
  dataFechamentoFaturaCartao?: string | null;
  /** @format date */
  dataVencimentoFaturaCartao?: string | null;
  statusFaturaCartao?: string | null;
  rateios?: RateioResponse[] | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  contaVinculada?: ContaVinculadaResumo;
  /** @format uuid */
  grupoReembolsoId?: string | null;
  /** @format uuid */
  grupoPagadoresId?: string | null;
  grupoReembolso?: GrupoReembolsoInfo;
  grupoPagadores?: GrupoPagadoresInfo;
  pagamento?: CodigoPagamentoResponse;
  participantes?: ParticipanteContaResponse[] | null;
}

export interface ContaPagarListResponse {
  items?: ContaPagarResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: ContaPagarListSummaryResponse;
}

export interface ContaPagarListSummaryResponse {
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  valorTotal?: number;
  /** @format double */
  totalPendente?: number;
  /** @format double */
  totalVencido?: number;
  /** @format double */
  totalVencendoHoje?: number;
  /** @format double */
  totalLiquidado?: number;
}

export interface ContaPagarResumoResponse {
  /** @format uuid */
  id?: string;
  numeroDocumento?: string | null;
  descricao?: string | null;
  /** @format uuid */
  recebedorId?: string;
  recebedorNome?: string | null;
  pagadorNome?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format uuid */
  formaPagamentoId?: string;
  formaPagamentoNome?: string | null;
  /** @format double */
  valorLiquido?: number;
  /** @format double */
  valorPago?: number | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format int32 */
  numeroParcela?: number;
  /** @format uuid */
  grupoParcelamentoId?: string | null;
  ehRecorrente?: boolean;
  /** @format uuid */
  cartaoId?: string | null;
  ehContaDaFatura?: boolean;
  /** @format uuid */
  faturaCartaoId?: string | null;
  /** @format uuid */
  planoId?: string | null;
  pagamento?: CodigoPagamentoResponse;
  /** @format uuid */
  contaVinculadaId?: string | null;
  participantes?: ParticipanteContaResponse[] | null;
}

export interface ContaPagarResumoResponseCursorPagedResult {
  items?: ContaPagarResumoResponse[] | null;
  nextCursor?: string | null;
  hasMore?: boolean;
}

export interface ContaReceberDetalheResponse {
  /** @format uuid */
  id?: string;
  numeroDocumento?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format uuid */
  recebedorId?: string | null;
  recebedorNome?: string | null;
  /** @format uuid */
  pagadorId?: string;
  pagadorNome?: string | null;
  /** @format date */
  dataVencimento?: string;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format uuid */
  formaPagamentoId?: string;
  formaPagamentoNome?: string | null;
  formaPagamentoEhCartao?: boolean;
  formaPagamentoBaixarAutomaticamente?: boolean;
  /** @format uuid */
  cartaoId?: string | null;
  cartaoNome?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  contaBancariaNome?: string | null;
  /** @format double */
  valorOriginal?: number;
  /** @format double */
  valorDesconto?: number;
  /** @format double */
  valorJuros?: number;
  /** @format double */
  valorMulta?: number;
  /** @format double */
  valorLiquido?: number;
  /** @format double */
  valorPago?: number | null;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format int32 */
  numeroParcela?: number;
  /** @format uuid */
  grupoParcelamentoId?: string | null;
  descricao?: string | null;
  observacao?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  ehRecorrente?: boolean;
  origem?: LancamentoOrigem;
  recorrencia?: RecorrenciaResponse;
  rateios?: RateioResponse[] | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  contaVinculada?: ContaVinculadaResumo;
  /** @format uuid */
  grupoReembolsoId?: string | null;
  /** @format uuid */
  grupoRecebedoresId?: string | null;
  grupoReembolso?: GrupoReembolsoInfo;
  grupoRecebedores?: GrupoPagadoresInfo;
  participantes?: ParticipanteContaResponse[] | null;
}

export interface ContaReceberListResponse {
  items?: ContaReceberResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: ContaReceberListSummaryResponse;
}

export interface ContaReceberListSummaryResponse {
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  valorTotal?: number;
  /** @format double */
  totalPendente?: number;
  /** @format double */
  totalVencido?: number;
  /** @format double */
  totalVencendoHoje?: number;
  /** @format double */
  totalLiquidado?: number;
}

export interface ContaReceberResumoResponse {
  /** @format uuid */
  id?: string;
  numeroDocumento?: string | null;
  descricao?: string | null;
  /** @format uuid */
  pagadorId?: string;
  pagadorNome?: string | null;
  recebedorNome?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format uuid */
  formaPagamentoId?: string;
  formaPagamentoNome?: string | null;
  /** @format double */
  valorLiquido?: number;
  /** @format double */
  valorPago?: number | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format int32 */
  numeroParcela?: number;
  /** @format uuid */
  grupoParcelamentoId?: string | null;
  ehRecorrente?: boolean;
  /** @format uuid */
  contaVinculadaId?: string | null;
  participantes?: ParticipanteContaResponse[] | null;
}

export interface ContaVinculadaResumo {
  /** @format uuid */
  id?: string;
  tipo?: TipoContaVinculada;
  descricao?: string | null;
  /** @format double */
  valorLiquido?: number;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format date */
  dataVencimento?: string;
  pessoaNome?: string | null;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
}

export interface ConversaDetalheResponse {
  /** @format uuid */
  id?: string;
  /** @format date-time */
  criadaEmUtc?: string;
  mensagens?: ConversaMensagemResponse[] | null;
}

export interface ConversaMensagemResponse {
  /** @format uuid */
  id?: string;
  papel?: string | null;
  conteudo?: string | null;
  /** @format date-time */
  criadaEmUtc?: string;
}

export interface ConversaResumoResponse {
  /** @format uuid */
  id?: string;
  /** @format date-time */
  criadaEmUtc?: string;
  /** @format date-time */
  ultimaMensagemUtc?: string | null;
  ultimaMensagemResumo?: string | null;
  /** @format int32 */
  totalMensagens?: number;
}

export interface ConviteCriadoResponse {
  /** @format uuid */
  id?: string;
  emailConvidado?: string | null;
  papel?: string | null;
  /** @format date-time */
  expiraEmUtc?: string;
  token?: string | null;
}

export interface ConviteDetalhePublicoResponse {
  nomeFamilia?: string | null;
  emailConvidado?: string | null;
  papel?: string | null;
  valido?: boolean;
}

export interface ConviteFamiliaResponse {
  /** @format uuid */
  id?: string;
  emailConvidado?: string | null;
  papel?: string | null;
  status?: string | null;
  /** @format date-time */
  expiraEmUtc?: string;
}

export interface ConviteRecebidoResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  familiaId?: string;
  nomeFamilia?: string | null;
  papel?: string | null;
  /** @format date-time */
  expiraEmUtc?: string;
}

export interface CriarApiKeyRequest {
  nome?: string | null;
  /** @format date-time */
  expiraEmUtc?: string | null;
  escopo?: string | null;
}

export interface CriarCartaoRequest {
  nome?: string | null;
  bandeira?: string | null;
  numeroFinal?: string | null;
  /** @format int32 */
  diaFechamentoFatura?: number;
  /** @format int32 */
  diaVencimentoFatura?: number;
  /** @format uuid */
  contaBancariaPagamentoPadraoId?: string | null;
  /** @format double */
  limiteCredito?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format uuid */
  recebedorPadraoFaturaId?: string | null;
  /** @format uuid */
  formaPagamentoPadraoFaturaId?: string | null;
  /** @format uuid */
  pagadorPadraoId?: string | null;
}

export interface CriarCompraPlanejadaRequest {
  titulo?: string | null;
  descricao?: string | null;
  /** @format double */
  valorEstimado?: number;
  /** @format date */
  dataDesejada?: string | null;
  prioridade?: string | null;
  status?: string | null;
  parcelavel?: boolean;
  /** @format int32 */
  quantidadeParcelasDesejada?: number | null;
  /** @format uuid */
  contaGerencialId?: string;
  /** @format uuid */
  pagadorId?: string;
  link?: string | null;
  observacao?: string | null;
}

export interface CriarContaBancariaRequest {
  nome?: string | null;
  banco?: string | null;
  agencia?: string | null;
  numeroConta?: string | null;
  tipoConta?: string | null;
  /** @format double */
  saldoInicial?: number;
  /** @format date */
  dataSaldoInicial?: string;
  /** @format double */
  limiteCartoesCompartilhado?: number | null;
  ativo?: boolean;
  icone?: string | null;
  cor?: string | null;
  /** @format uuid */
  responsavelPessoaId?: string | null;
}

export interface CriarContaGerencialRequest {
  codigo?: string | null;
  descricao?: string | null;
  tipo?: ContaGerencialTipo;
  /** @format uuid */
  contaPaiId?: string | null;
  /** @format uuid */
  membroPadraoId?: string | null;
  ativo?: boolean;
  ehPadraoRecebimentoFaturaCartao?: boolean;
  /** @format uuid */
  contaGerencialContrariaId?: string | null;
}

export interface CriarContaPagarRequest {
  /** @format uuid */
  origemCompraPlanejadaId?: string | null;
  numeroDocumento?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  recebedorId?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format uuid */
  cartaoId?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format double */
  valorOriginal?: number;
  /** @format double */
  valorDesconto?: number;
  /** @format double */
  valorJuros?: number;
  /** @format double */
  valorMulta?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
  recorrencia?: RecorrenciaConfigRequest;
  /** @format date */
  dataCompra?: string | null;
  forcarProximaFatura?: boolean;
  /** @format uuid */
  contaVinculadaOrigemId?: string | null;
  pagadoresAdicionaisIds?: string[] | null;
  valoresPorPagador?: number[] | null;
  modoDivisao?: ModoDivisaoConta;
  codigoPagamento?: string | null;
  criarMesmoAssim?: boolean;
}

export interface CriarContaReceberRequest {
  numeroDocumento?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  pagadorId?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format uuid */
  cartaoId?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  /** @format date */
  dataLiquidacao?: string | null;
  /** @format double */
  valorOriginal?: number;
  /** @format double */
  valorDesconto?: number;
  /** @format double */
  valorJuros?: number;
  /** @format double */
  valorMulta?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
  recorrencia?: RecorrenciaConfigRequest;
  /** @format uuid */
  contaVinculadaOrigemId?: string | null;
  pagadoresAdicionaisIds?: string[] | null;
  valoresPorPagador?: number[] | null;
  modoDivisao?: ModoDivisaoConta;
  criarMesmoAssim?: boolean;
}

export interface CriarConviteFamiliaRequest {
  email?: string | null;
  papel?: string | null;
}

export interface CriarFormaPagamentoRequest {
  nome?: string | null;
  tipo?: FormaPagamentoTipo;
  ehCartao?: boolean;
  baixarAutomaticamente?: boolean;
  ativo?: boolean;
}

export interface CriarInvestimentoRequest {
  nome?: string | null;
  emissor?: string | null;
  tipo?: TipoInvestimento;
  liquidez?: LiquidezInvestimento;
  /** @format double */
  valorInvestido?: number;
  /** @format date */
  dataAplicacao?: string;
  /** @format date */
  dataVencimento?: string | null;
  /** @format double */
  taxaAnual?: number | null;
  /** @format uuid */
  contaBancariaVinculadaId?: string;
}

export interface CriarItemFaturaRequest {
  descricao?: string | null;
  /** @format uuid */
  recebedorId?: string;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  formaPagamentoId?: string;
  rateios?: RateioRequest[] | null;
  recorrencia?: RecorrenciaConfigRequest;
  reembolso?: ReembolsoFaturaConfig;
  observacao?: string | null;
  aprender?: boolean;
  camposParaAprender?: string[] | null;
  pagadoresAdicionaisIds?: string[] | null;
  valoresPorPagador?: number[] | null;
  modoDivisao?: ModoDivisaoConta;
}

export interface CriarLancamentoItemExtratoRequest {
  descricao?: string | null;
  /** @format uuid */
  contraparteId?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  rateios?: RateioRequest[] | null;
  /** @format uuid */
  responsavelId?: string | null;
  observacao?: string | null;
}

export interface CriarPessoaRequest {
  nome?: string | null;
  tipoPessoa?: PessoaTipo;
  cpfCnpj?: string | null;
  email?: string | null;
  telefone?: string | null;
  observacao?: string | null;
  chavesPix?: PessoaChavePixRequest[] | null;
  ehPagador?: boolean;
  ehRecebedor?: boolean;
  /** @format uuid */
  contaGerencialDespesaId?: string | null;
  /** @format uuid */
  contaGerencialReceitaId?: string | null;
}

export interface CriarPlanoRequest {
  nome?: string | null;
  descricao?: string | null;
  /** @format double */
  valorMensal?: number;
  /** @format int32 */
  numParcelas?: number;
  /** @format uuid */
  contaBancariaCaixaId?: string;
  /** @format uuid */
  formaPagamentoId?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
}

export interface CriarReembolsoContaPagarRequest {
  /** @format uuid */
  contaOrigemId?: string;
  parcelarIgual?: boolean;
  /** @format double */
  valorTotal?: number;
  pagadoresIds?: string[] | null;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format date */
  dataVencimento?: string;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
  /** @format uuid */
  recebedorId?: string | null;
  aplicarNaRecorrencia?: boolean | null;
}

export interface CriarReembolsoContaPagarResponse {
  /** @format uuid */
  grupoReembolsoId?: string;
  contasReceber?: ReembolsoContaResumo[] | null;
  recorrente?: boolean;
  /** @format uuid */
  regraRecorrenciaId?: string | null;
}

export interface CriarReembolsoContaReceberRequest {
  /** @format uuid */
  contaOrigemId?: string;
  parcelarIgual?: boolean;
  /** @format double */
  valorTotal?: number;
  recebedoresIds?: string[] | null;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format date */
  dataVencimento?: string;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
  /** @format uuid */
  pagadorId?: string | null;
}

export interface CriarReembolsoContaReceberResponse {
  /** @format uuid */
  grupoReembolsoId?: string;
  contasPagar?: ReembolsoContaPagarResumo[] | null;
}

export interface CriarTransferenciaRequest {
  /** @format uuid */
  contaBancariaOrigemId?: string;
  /** @format uuid */
  contaBancariaDestinoId?: string;
  /** @format double */
  valor?: number;
  /** @format date */
  dataTransferencia?: string;
  descricao?: string | null;
}

export interface CriarWorkspaceRequest {
  nome?: string | null;
}

export interface CurrentUserResponse {
  isAuthenticated?: boolean;
  userId?: string | null;
  authMode?: string | null;
}

export interface DashboardAnomaliaEvidencia {
  /** @format uuid */
  contaPagarId?: string;
  /** @format date */
  data?: string;
  /** @format double */
  valor?: number;
}

export interface DashboardAnomaliaItem {
  id?: string | null;
  tipo?: string | null;
  descricao?: string | null;
  regra?: string | null;
  /** @format double */
  valorAtual?: number;
  /** @format double */
  valorBase?: number | null;
  evidencias?: DashboardAnomaliaEvidencia[] | null;
}

export interface DashboardAnomaliasResponse {
  mesReferencia?: string | null;
  /** @format date */
  historicoInicial?: string;
  completo?: boolean;
  /** @format int32 */
  contasAnalisadas?: number;
  itens?: DashboardAnomaliaItem[] | null;
}

export interface DashboardCentralPrevisaoItemResponse {
  tipoReferencia?: string | null;
  /** @format uuid */
  referenciaId?: string;
  /** @format date */
  data?: string;
  tipoMovimentacao?: TipoMovimentacaoResponse;
  origem?: DashboardCentralPrevisaoOrigem;
  status?: DashboardCentralPrevisaoStatus;
  descricao?: string | null;
  /** @format double */
  valor?: number;
  pessoaNome?: string | null;
  responsavelNome?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  contaGerencialCodigo?: string | null;
  contaGerencialDescricao?: string | null;
}

export interface DashboardCentralPrevisaoItensResponse {
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  /** @format date */
  data?: string | null;
  origem?: DashboardCentralPrevisaoOrigem[] | null;
  status?: DashboardCentralPrevisaoStatus[] | null;
  itens?: DashboardCentralPrevisaoItemResponse[] | null;
}

export interface DashboardCentralPrevisaoResumoItemResponse {
  /** @format date */
  data?: string;
  tipoMovimentacao?: TipoMovimentacaoResponse;
  origem?: DashboardCentralPrevisaoOrigem;
  status?: DashboardCentralPrevisaoStatus;
  /** @format int32 */
  quantidadeItens?: number;
  /** @format double */
  valorTotal?: number;
}

export interface DashboardCentralPrevisaoResumoResponse {
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  origem?: DashboardCentralPrevisaoOrigem[] | null;
  status?: DashboardCentralPrevisaoStatus[] | null;
  itens?: DashboardCentralPrevisaoResumoItemResponse[] | null;
}

export interface DashboardComparativoMensalItemResponse {
  competencia?: string | null;
  competenciaLabel?: string | null;
  /** @format double */
  receitas?: number;
  /** @format double */
  despesas?: number;
  /** @format double */
  saldo?: number;
  /** @format double */
  variacaoReceitas?: number | null;
  /** @format double */
  variacaoDespesas?: number | null;
}

export interface DashboardComparativoMensalResponse {
  itens?: DashboardComparativoMensalItemResponse[] | null;
}

export interface DashboardContaGerencialLancamentoItemResponse {
  /** @format uuid */
  lancamentoId?: string;
  tipoLancamento?: string | null;
  descricao?: string | null;
  pessoaNome?: string | null;
  /** @format date */
  dataEmissao?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valorLancamento?: number;
  /** @format double */
  valorRateio?: number;
  statusCodigo?: string | null;
  statusNome?: string | null;
}

export interface DashboardContaGerencialLancamentosResponse {
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  tipo?: string | null;
  /** @format uuid */
  contaGerencialId?: string;
  contaGerencialCodigo?: string | null;
  contaGerencialDescricao?: string | null;
  itens?: DashboardContaGerencialLancamentoItemResponse[] | null;
}

export interface DashboardContaGerencialResumoItemResponse {
  /** @format uuid */
  contaGerencialId?: string;
  codigo?: string | null;
  descricao?: string | null;
  tipo?: string | null;
  /** @format double */
  valorTotal?: number;
  /** @format int32 */
  quantidadeLancamentos?: number;
  /** @format date */
  ultimaDataLancamento?: string;
}

export interface DashboardContaGerencialResumoResponse {
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  /** @format double */
  totalReceitas?: number;
  /** @format double */
  totalDespesas?: number;
  /** @format double */
  saldo?: number;
  itens?: DashboardContaGerencialResumoItemResponse[] | null;
}

export interface DashboardContaGerencialSerieDiaResponse {
  /** @format date */
  data?: string;
  /** @format double */
  totalReceitas?: number;
  /** @format double */
  totalDespesas?: number;
  /** @format double */
  saldo?: number;
}

export interface DashboardContaGerencialSerieResponse {
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  tipo?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  itens?: DashboardContaGerencialSerieDiaResponse[] | null;
}

export interface DashboardContaResumoResponse {
  /** @format uuid */
  id?: string;
  tipoLancamento?: string | null;
  descricao?: string | null;
  pessoaNome?: string | null;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valor?: number;
  statusCodigo?: string | null;
  statusNome?: string | null;
}

export interface DashboardFluxoCaixaDiaResponse {
  /** @format date */
  data?: string;
  /** @format double */
  saldoInicial?: number;
  /** @format double */
  entradasPrevistas?: number;
  /** @format double */
  saidasPrevistas?: number;
  /** @format double */
  saldoFinalPrevisto?: number;
  riscoSaldoNegativo?: boolean;
}

export interface DashboardFluxoCaixaResponse {
  visao?: DashboardFluxoCaixaVisao;
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  riscoSaldoNegativo?: boolean;
  itens?: DashboardFluxoCaixaDiaResponse[] | null;
}

export interface DashboardMovimentacaoResumoResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  dataMovimentacao?: string;
  tipo?: TipoMovimentacaoResponse;
  natureza?: NaturezaMovimentacaoResponse;
  /** @format double */
  valor?: number;
  observacaoResumida?: string | null;
  /** @format uuid */
  contaPagarId?: string | null;
  /** @format uuid */
  contaReceberId?: string | null;
  /** @format uuid */
  faturaCartaoId?: string | null;
}

export interface DashboardResponsavelItemResponse {
  /** @format uuid */
  responsavelId?: string | null;
  responsavelNome?: string | null;
  /** @format double */
  totalDespesas?: number;
  /** @format double */
  totalDespesasCartao?: number;
  /** @format double */
  totalReceitas?: number;
  /** @format double */
  saldoLiquido?: number;
  /** @format int32 */
  quantidadeLancamentos?: number;
}

export interface DashboardResponsavelResumoResponse {
  /** @format date */
  dataInicial?: string;
  /** @format int32 */
  dias?: number;
  /** @format double */
  totalDespesas?: number;
  /** @format double */
  totalReceitas?: number;
  itens?: DashboardResponsavelItemResponse[] | null;
}

export interface DashboardResultadoMesComposicaoResponse {
  competencia?: string | null;
  tipo?: string | null;
  /** @format double */
  total?: number;
  /** @format int32 */
  quantidade?: number;
  itens?: DashboardResultadoMesItemResponse[] | null;
}

export interface DashboardResultadoMesItemResponse {
  /** @format uuid */
  id?: string;
  origem?: string | null;
  descricao?: string | null;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valor?: number;
  status?: string | null;
  itemCartao?: boolean;
}

export interface DashboardResultadoMesResponse {
  competencia?: string | null;
  /** @format double */
  receitas?: number;
  /** @format double */
  despesas?: number;
  /** @format double */
  saldo?: number;
}

export interface DashboardResumoResponse {
  /** @format double */
  saldoAtual?: number;
  /** @format double */
  totalAPagar?: number;
  /** @format double */
  totalAReceber?: number;
  /** @format double */
  saldoProjetado?: number;
  riscoSaldoNegativo?: boolean;
  contasVencidas?: DashboardContaResumoResponse[] | null;
  contasAVencer?: DashboardContaResumoResponse[] | null;
  movimentacoesRecentes?: DashboardMovimentacaoResumoResponse[] | null;
  /** @format int32 */
  quantidadeAPagar?: number;
  /** @format int32 */
  quantidadeAReceber?: number;
  /** @format double */
  totalAPagarVencido?: number;
  /** @format double */
  totalAReceberVencido?: number;
  /** @format int32 */
  quantidadeAPagarVencidas?: number;
  /** @format int32 */
  quantidadeAReceberVencidas?: number;
  /** @format int32 */
  quantidadeVencidas?: number;
  /** @format int32 */
  quantidadeAVencer?: number;
}

export interface DefinirAvisoRecorrenciaRequest {
  avisar?: boolean;
}

export interface DefinirCodigoPagamentoFaturaRequest {
  codigoPagamento?: string | null;
}

export interface DefinirCodigosPagamentoRecorrenciaRequest {
  itens?: CodigoPagamentoCompetenciaRequest[] | null;
}

export interface DesfazerOperacaoResponse {
  /** @format uuid */
  operacaoId?: string;
  /** @format int32 */
  revertidos?: number;
  mensagem?: string | null;
}

export interface DispensarAlertaRequest {
  tipo?: string | null;
  chave?: string | null;
}

export interface EditarTransferenciaRequest {
  /** @format date */
  data?: string;
  /** @format double */
  valor?: number;
  /** @format uuid */
  contaBancariaOrigemId?: string;
  /** @format uuid */
  contaBancariaDestinoId?: string;
  observacao?: string | null;
}

export interface EncerrarInvestimentoRequest {
  /** @format double */
  valorResgate?: number;
}

export interface EncerrarRecorrenciaRequest {
  /** @format date */
  dataFim?: string;
}

export interface EntradaIndiceManual {
  ferramenta?: string | null;
  resumo?: string | null;
  somenteLeitura?: boolean;
  aceitaLote?: boolean;
}

export interface ErroImportacaoFaturaResponse {
  codigo?: string | null;
  mensagem?: string | null;
}

export interface ExcluirContaRequest {
  confirmacao?: string | null;
  idToken?: string | null;
}

export interface ExcluirFamiliaRequest {
  confirmacao?: string | null;
  idToken?: string | null;
}

export interface ExclusaoDadosResponse {
  usuarioAnonimizado?: boolean;
  /** @format int32 */
  familiasExpurgadas?: number;
  /** @format int32 */
  familiasComExpurgoPendente?: number;
}

export interface ExtrairCodigosPagamentoResponse {
  candidatos?: CodigoPagamentoCandidatoResponse[] | null;
  avisos?: string[] | null;
}

export interface FamiliaDetalheResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  meuPapel?: string | null;
  membros?: MembroFamiliaResponse[] | null;
  convitesPendentes?: ConviteFamiliaResponse[] | null;
}

export interface FamiliaResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  papel?: string | null;
}

export interface FaturaAgrupamentoResumoResponse {
  chave?: string | null;
  label?: string | null;
  /** @format int32 */
  quantidadeFaturas?: number;
  /** @format double */
  valorTotal?: number;
}

export interface FaturaDetalheResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  cartaoId?: string;
  cartaoNome?: string | null;
  competencia?: string | null;
  /** @format date */
  dataFechamento?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valorTotal?: number;
  /** @format date */
  dataPagamento?: string | null;
  /** @format uuid */
  contaBancariaPagamentoId?: string | null;
  contaBancariaPagamentoNome?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  observacao?: string | null;
  itens?: FaturaItemResponse[] | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  /** @format double */
  valorConferido?: number;
  /** @format double */
  valorDocumento?: number | null;
  codigoPagamento?: string | null;
  tipoCodigoPagamento?: string | null;
  tipoCodigoPagamentoDescricao?: string | null;
  /** @format uuid */
  contaPagarFaturaId?: string | null;
}

export interface FaturaItemResponse {
  /** @format uuid */
  contaPagarId?: string;
  descricao?: string | null;
  recebedorNome?: string | null;
  pagadorNome?: string | null;
  /** @format date */
  dataCompra?: string;
  /** @format double */
  valorLiquido?: number;
  statusCodigo?: string | null;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  ehEstorno?: boolean;
  gerouReembolso?: boolean;
  reembolsoContaReceberIds?: string[] | null;
  ehRecorrente?: boolean;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  reembolsoContaReceberId?: string | null;
}

export interface FaturaItensResponse {
  items?: FaturaItemResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface FaturaListResponse {
  items?: FaturaResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: FaturaListSummaryResponse;
}

export interface FaturaListSummaryResponse {
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  valorTotal?: number;
  porCartao?: FaturaAgrupamentoResumoResponse[] | null;
  porCompetencia?: FaturaAgrupamentoResumoResponse[] | null;
}

export interface FaturaResumoResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  cartaoId?: string;
  cartaoNome?: string | null;
  competencia?: string | null;
  /** @format date */
  dataFechamento?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valorTotal?: number;
  /** @format date */
  dataPagamento?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format int32 */
  quantidadeItens?: number;
  /** @format double */
  valorConferido?: number;
  /** @format double */
  valorDocumento?: number | null;
  codigoPagamento?: string | null;
  tipoCodigoPagamento?: string | null;
  tipoCodigoPagamentoDescricao?: string | null;
  /** @format uuid */
  contaPagarFaturaId?: string | null;
}

export interface FechamentoMensalItemResponse {
  id?: string | null;
  titulo?: string | null;
  descricao?: string | null;
  status?: string | null;
  bloqueante?: boolean;
  /** @format int32 */
  quantidade?: number;
  /** @format double */
  valor?: number | null;
  rotaAcao?: string | null;
}

export interface FechamentoMensalResponse {
  competencia?: string | null;
  status?: string | null;
  prontoParaFechar?: boolean;
  /** @format int32 */
  quantidadeBloqueios?: number;
  /** @format double */
  totalReceitas?: number;
  /** @format double */
  totalDespesas?: number;
  /** @format double */
  saldo?: number;
  /** @format double */
  totalPendente?: number;
  /** @format double */
  totalVencido?: number;
  /** @format int32 */
  quantidadeLancamentos?: number;
  /** @format int32 */
  quantidadeSemCategoria?: number;
  /** @format int32 */
  quantidadeSemResponsavel?: number;
  /** @format int32 */
  quantidadeConciliacoesPendentes?: number;
  /** @format uuid */
  fechadoPorUsuarioId?: string | null;
  /** @format date-time */
  fechadoEmUtc?: string | null;
  /** @format uuid */
  reabertoPorUsuarioId?: string | null;
  /** @format date-time */
  reabertoEmUtc?: string | null;
  justificativaReabertura?: string | null;
  itens?: FechamentoMensalItemResponse[] | null;
}

export interface FecharFaturaRequest {
  codigoPagamento?: string | null;
}

export interface FormaPagamentoDetalheResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  tipo?: FormaPagamentoTipo;
  ehCartao?: boolean;
  baixarAutomaticamente?: boolean;
  ativo?: boolean;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
}

export interface FormaPagamentoResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  tipo?: FormaPagamentoTipo;
  ehCartao?: boolean;
  baixarAutomaticamente?: boolean;
  ativo?: boolean;
}

export interface FormaPagamentoResumoResponsePagedResult {
  items?: FormaPagamentoResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface GerarOcorrenciasRecorrenciaRequest {
  /** @format date */
  ateData?: string;
}

export interface GerarOcorrenciasResultResponse {
  /** @format int32 */
  regrasEncontradas?: number;
  /** @format int32 */
  regrasProcessadas?: number;
  /** @format int32 */
  ocorrenciasGeradas?: number;
  /** @format int32 */
  erros?: number;
}

export interface GoogleLoginRequest {
  idToken?: string | null;
  nonce?: string | null;
}

export interface GrupoIndiceManual {
  chave?: string | null;
  titulo?: string | null;
  ferramentas?: EntradaIndiceManual[] | null;
}

export interface GrupoPagadoresInfo {
  /** @format uuid */
  grupoPagadoresId?: string;
  contas?: ContaVinculadaResumo[] | null;
}

export interface GrupoReembolsoInfo {
  /** @format uuid */
  grupoReembolsoId?: string;
  contas?: ContaVinculadaResumo[] | null;
  recorrente?: ReembolsoRecorrenteInfo;
  /** @format uuid */
  regraRecorrenciaOrigemId?: string | null;
}

export interface HistoricoEntradaResponse {
  /** @format uuid */
  id?: string;
  acao?: string | null;
  realizadoPor?: string | null;
  /** @format date-time */
  ocorreuEmUtc?: string;
  alteracoes?: AlteracaoCampoResponse[] | null;
  /** @format uuid */
  regraRecorrenciaId?: string | null;
}

export interface ImportacaoFaturaResponse {
  /** @format uuid */
  id?: string;
  status?: string | null;
  etapa?: string | null;
  nomeArquivo?: string | null;
  /** @format uuid */
  faturaId?: string | null;
  /** @format uuid */
  conciliacaoId?: string | null;
  cartaoDetectado?: CartaoImportacaoResponse;
  criterioCartao?: string | null;
  /** @format date */
  vencimentoDetectado?: string | null;
  vencimentoInferido?: boolean;
  faturaCriada?: boolean;
  sessaoReutilizada?: boolean;
  statusFatura?: string | null;
  /** @format int32 */
  totalItens?: number;
  leituraParcial?: boolean;
  /** @format double */
  diferencaLeitura?: number | null;
  ambiguidade?: AmbiguidadeImportacaoResponse;
  erro?: ErroImportacaoFaturaResponse;
  avisos?: string[] | null;
  /** @format date-time */
  criadoEmUtc?: string;
  /** @format date-time */
  atualizadoEmUtc?: string;
}

export interface ImportacaoWhatsappDetalheResponse {
  /** @format uuid */
  id?: string;
  tipoOrigemCodigo?: string | null;
  tipoOrigemNome?: string | null;
  remetente?: string | null;
  textoBruto?: string | null;
  nomeArquivo?: string | null;
  caminhoArquivo?: string | null;
  mimeType?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format double */
  confiancaExtracao?: number | null;
  mensagemErro?: string | null;
  /** @format date-time */
  recebidoEmUtc?: string;
  /** @format date-time */
  processadoEmUtc?: string | null;
  /** @format date-time */
  confirmadoEmUtc?: string | null;
  /** @format date-time */
  rejeitadoEmUtc?: string | null;
  possuiGeracaoFinanceira?: boolean;
  itens?: ItemImportadoWhatsappResponse[] | null;
}

export interface ImportacaoWhatsappResumoResponse {
  /** @format uuid */
  id?: string;
  tipoOrigemCodigo?: string | null;
  tipoOrigemNome?: string | null;
  remetente?: string | null;
  textoBruto?: string | null;
  nomeArquivo?: string | null;
  mimeType?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format double */
  confiancaExtracao?: number | null;
  /** @format int32 */
  quantidadeItens?: number;
  /** @format int32 */
  quantidadePendentes?: number;
  /** @format date-time */
  recebidoEmUtc?: string;
  /** @format date-time */
  processadoEmUtc?: string | null;
}

export interface ImportacaoWhatsappResumoResponsePagedResult {
  items?: ImportacaoWhatsappResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface IndicadoresBcbResponse {
  /** @format double */
  selicAnual?: number | null;
  /** @format double */
  cdiAnual?: number | null;
  /** @format double */
  ipcaAcumulado12m?: number | null;
  /** @format date-time */
  atualizadoEm?: string | null;
}

export interface IndiceManual {
  instrucoes?: string | null;
  visaoGeral?: SecaoIndiceManual[] | null;
  grupos?: GrupoIndiceManual[] | null;
}

export interface InvestimentoListResponse {
  items?: InvestimentoResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface InvestimentoResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  emissor?: string | null;
  tipo?: TipoInvestimento;
  tipoLabel?: string | null;
  liquidez?: LiquidezInvestimento;
  liquidezLabel?: string | null;
  /** @format double */
  valorInvestido?: number;
  /** @format double */
  valorAtual?: number;
  /** @format double */
  rendimento?: number;
  /** @format double */
  rendimentoPercent?: number;
  /** @format date */
  dataAplicacao?: string;
  /** @format date */
  dataVencimento?: string | null;
  /** @format double */
  taxaAnual?: number | null;
  /** @format uuid */
  contaBancariaVinculadaId?: string;
  contaBancariaNome?: string | null;
  encerrado?: boolean;
  /** @format date-time */
  createdAtUtc?: string;
}

export interface ItemConciliacaoResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  data?: string;
  descricao?: string | null;
  /** @format double */
  valor?: number;
  documento?: string | null;
  status?: string | null;
  /** @format uuid */
  movimentacaoVinculadaId?: string | null;
  /** @format uuid */
  sugestaoMovimentacaoId?: string | null;
  /** @format double */
  scoreSugestao?: number | null;
  sugestaoMovimentacao?: MovimentacaoConciliacaoResponse;
  movimentacaoVinculada?: MovimentacaoConciliacaoResponse;
}

export interface ItemFaturaConciliacaoResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  data?: string;
  descricaoOriginal?: string | null;
  /** @format double */
  valor?: number;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  status?: string | null;
  /** @format uuid */
  contaPagarVinculadaId?: string | null;
  /** @format double */
  valorAnteriorSistema?: number | null;
  candidatos?: CandidatoConciliacaoResponse[] | null;
  preferencias?: PreferenciasFaturaResponse;
  rascunho?: any;
  /** @format date-time */
  atualizadoEmUtc?: string;
  sugestao?: SugestaoItemConciliacaoResponse;
  /** @format uuid */
  pagadorSugeridoId?: string | null;
  origemPagador?: string | null;
}

export interface ItemImportadoWhatsappResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  importacaoWhatsappId?: string;
  tipoSugestaoCodigo?: string | null;
  tipoSugestaoNome?: string | null;
  payloadSugeridoJson?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
  descricaoAjustada?: string | null;
  marcarComoRecorrente?: boolean;
  /** @format uuid */
  contaGerencialId?: string | null;
  contaGerencialDescricao?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  pagadorNome?: string | null;
  /** @format uuid */
  contaReceberId?: string | null;
  statusPrevisaoCodigo?: string | null;
  statusPrevisaoNome?: string | null;
  observacao?: string | null;
  /** @format date-time */
  confirmadoEmUtc?: string | null;
  /** @format date-time */
  rejeitadoEmUtc?: string | null;
  predicao?: PredicaoClassificacaoImportacaoWhatsappResponse;
}

export interface ItemLixeiraResponse {
  tipo?: string | null;
  /** @format uuid */
  id?: string;
  descricao?: string | null;
  /** @format double */
  valor?: number | null;
  /** @format date-time */
  excluidoEmUtc?: string;
  /** @format date-time */
  expiraEmUtc?: string;
  /** @format int32 */
  diasRestantes?: number;
  /** @format int32 */
  dependentes?: number;
}

export interface ItemLoteFaturaRequest {
  /** @format uuid */
  itemId?: string;
  acao?: string | null;
  vincular?: VincularItemFaturaRequest;
  criar?: CriarItemFaturaRequest;
}

export interface ItemLoteRequest {
  acao?: string | null;
  /** @format uuid */
  id?: string | null;
  dados?: any;
}

export interface ItemLoteResponse {
  /** @format int32 */
  indice?: number;
  status?: string | null;
  /** @format uuid */
  id?: string | null;
  motivo?: string | null;
  detalhe?: string | null;
}

export interface ItemPreviaAlteracaoRecorrencia {
  /** @format uuid */
  contaId?: string;
  competencia?: string | null;
  /** @format date */
  vencimento?: string;
  /** @format double */
  valorAtual?: number;
  statusCodigo?: string | null;
  editadaIndividualmente?: boolean;
}

export interface ItemPropagacaoReembolso {
  /** @format uuid */
  contaReceberId?: string;
  competencia?: string | null;
  /** @format date */
  vencimentoAtual?: string;
  /** @format date */
  vencimentoNovo?: string;
  /** @format double */
  valorAtual?: number;
  /** @format double */
  valorNovo?: number;
  statusCodigo?: string | null;
  editadaIndividualmente?: boolean;
}

export interface ItemRestaurarRequest {
  tipo?: string | null;
  /** @format uuid */
  id?: string;
}

export interface LancamentoItemExtratoResponse {
  /** @format uuid */
  itemId?: string;
  /** @format uuid */
  movimentacaoId?: string;
  /** @format uuid */
  contaPagarId?: string | null;
  /** @format uuid */
  contaReceberId?: string | null;
}

export interface LiquidacaoLoteItemResponse {
  /** @format uuid */
  id?: string;
  sucesso?: boolean;
  statusCodigo?: string | null;
  /** @format double */
  valorLiquidado?: number | null;
  erro?: string | null;
}

export interface LiquidacaoLoteResponse {
  /** @format int32 */
  total?: number;
  /** @format int32 */
  liquidadas?: number;
  /** @format int32 */
  falhas?: number;
  itens?: LiquidacaoLoteItemResponse[] | null;
}

export interface LiquidarContaPagarRequest {
  /** @format double */
  valorLiquidacao?: number;
  /** @format date */
  dataLiquidacao?: string;
  /** @format uuid */
  contaBancariaId?: string;
  /** @format uuid */
  formaPagamentoId?: string | null;
  atualizarValorConta?: boolean;
  atualizarRecorrencia?: boolean;
  cancelarValorRestante?: boolean;
  meiosPagamento?: MeioPagamentoLiquidacaoRequest[] | null;
}

export interface LiquidarContaReceberRequest {
  /** @format double */
  valorLiquidacao?: number;
  /** @format date */
  dataLiquidacao?: string;
  /** @format uuid */
  contaBancariaId?: string;
  /** @format uuid */
  formaPagamentoId?: string | null;
  atualizarValorConta?: boolean;
  atualizarRecorrencia?: boolean;
  cancelarValorRestante?: boolean;
  meiosPagamento?: MeioPagamentoLiquidacaoRequest[] | null;
}

export interface LiquidarContasLoteRequest {
  ids?: string[] | null;
  /** @format date */
  dataLiquidacao?: string;
  /** @format uuid */
  contaBancariaId?: string;
  /** @format uuid */
  formaPagamentoId?: string | null;
}

export interface LixeiraListResponse {
  itens?: ItemLixeiraResponse[] | null;
  /** @format int32 */
  total?: number;
  /** @format int32 */
  pagina?: number;
  /** @format int32 */
  tamanhoPagina?: number;
}

export interface LoteRequest {
  itens?: ItemLoteRequest[] | null;
  atomico?: boolean | null;
}

export interface LoteResponse {
  /** @format uuid */
  operacaoId?: string | null;
  simulado?: boolean;
  atomico?: boolean;
  /** @format int32 */
  total?: number;
  /** @format int32 */
  ok?: number;
  /** @format int32 */
  recusados?: number;
  /** @format int32 */
  erros?: number;
  itens?: ItemLoteResponse[] | null;
}

export interface ManualFerramenta {
  ferramenta?: string | null;
  grupo?: string | null;
  grupoTitulo?: string | null;
  resumo?: string | null;
  somenteLeitura?: boolean;
  aceitaLote?: boolean;
  secoes?: SecaoManual[] | null;
  campos?: CampoManual[] | null;
  receitas?: ReceitaManual[] | null;
}

export interface MeioPagamentoLiquidacaoRequest {
  /** @format uuid */
  contaBancariaId?: string;
  /** @format double */
  valor?: number;
  /** @format uuid */
  formaPagamentoId?: string | null;
}

export interface MembroFamiliaResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  usuarioId?: string;
  nome?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  papel?: string | null;
}

export interface MesclagemPessoaResponse {
  /** @format uuid */
  origemId?: string;
  origemNome?: string | null;
  /** @format uuid */
  destinoId?: string;
  destinoNome?: string | null;
  simulado?: boolean;
  /** @format int32 */
  contasPagar?: number;
  /** @format int32 */
  contasReceber?: number;
  /** @format int32 */
  participacoes?: number;
  /** @format int32 */
  recorrencias?: number;
  /** @format int32 */
  planos?: number;
  /** @format int32 */
  comprasPlanejadas?: number;
  /** @format int32 */
  itensWhatsapp?: number;
  /** @format int32 */
  categoriasMembroPadrao?: number;
  /** @format int32 */
  cartoesPadrao?: number;
  /** @format int32 */
  itensConciliacao?: number;
  /** @format int32 */
  memoriasEstabelecimento?: number;
  /** @format int32 */
  chavesPix?: number;
  /** @format int32 */
  total?: number;
  /** @format int32 */
  contasBancarias?: number;
  /** @format int32 */
  reembolsosRecorrentes?: number;
  origemStatus?: PessoaStatus;
  referencias?: ReferenciaPessoaResponse[] | null;
  conflitos?: ConflitoMesclagemPessoaResponse[] | null;
}

export interface MesclarPessoaRequest {
  /** @format uuid */
  destinoId?: string;
}

export interface MetaOrcamentoResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  contaGerencialId?: string;
  competencia?: string | null;
  /** @format double */
  valorMeta?: number;
}

export interface MovimentacaoConciliacaoResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  data?: string;
  /** @format double */
  valor?: number;
  tipo?: string | null;
  descricao?: string | null;
  statusCodigo?: string | null;
  statusNome?: string | null;
}

export interface MovimentacaoDetalheResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  dataMovimentacao?: string;
  tipo?: TipoMovimentacaoResponse;
  natureza?: NaturezaMovimentacaoResponse;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format double */
  valor?: number;
  /** @format uuid */
  contaBancariaId?: string | null;
  contaBancariaNome?: string | null;
  /** @format uuid */
  contaPagarId?: string | null;
  /** @format uuid */
  contaReceberId?: string | null;
  /** @format uuid */
  faturaCartaoId?: string | null;
  observacao?: string | null;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  /** @format uuid */
  transferenciaId?: string | null;
  podeEditar?: boolean;
  /** @format uuid */
  responsavelId?: string | null;
  responsavelNome?: string | null;
  /** @format uuid */
  contaBancariaOrigemId?: string | null;
  contaBancariaOrigemNome?: string | null;
  /** @format uuid */
  contaBancariaDestinoId?: string | null;
  contaBancariaDestinoNome?: string | null;
  /** @format uuid */
  movimentacaoVinculadaId?: string | null;
  movimentacaoVinculadaTipo?: TipoMovimentacaoResponse;
  movimentacaoVinculadaContaBancariaNome?: string | null;
}

export interface MovimentacaoListResponse {
  items?: MovimentacaoResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: MovimentacaoListSummaryResponse;
}

export interface MovimentacaoListSummaryResponse {
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  totalEntradas?: number;
  /** @format double */
  totalSaidas?: number;
  /** @format double */
  saldoLiquido?: number;
  porContaBancaria?: MovimentacaoResumoContaBancariaResponse[] | null;
}

export interface MovimentacaoResumoContaBancariaResponse {
  /** @format uuid */
  contaBancariaId?: string | null;
  contaBancariaNome?: string | null;
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  totalEntradas?: number;
  /** @format double */
  totalSaidas?: number;
  /** @format double */
  saldo?: number;
}

export interface MovimentacaoResumoResponse {
  /** @format uuid */
  id?: string;
  /** @format date */
  dataMovimentacao?: string;
  tipo?: TipoMovimentacaoResponse;
  natureza?: NaturezaMovimentacaoResponse;
  statusCodigo?: string | null;
  statusNome?: string | null;
  /** @format double */
  valor?: number;
  /** @format uuid */
  contaBancariaId?: string | null;
  contaBancariaNome?: string | null;
  /** @format uuid */
  contaPagarId?: string | null;
  /** @format uuid */
  contaReceberId?: string | null;
  /** @format uuid */
  faturaCartaoId?: string | null;
  observacao?: string | null;
  responsavelNome?: string | null;
  /** @format uuid */
  responsavelId?: string | null;
  /** @format uuid */
  transferenciaId?: string | null;
}

export interface MuseMensagemResponse {
  role?: string | null;
  content?: string | null;
}

export interface MuseSolicitacaoPendenteResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  familiaId?: string;
  tier?: string | null;
  systemPrompt?: string | null;
  messages?: MuseMensagemResponse[] | null;
  tools?: MuseToolResponse[] | null;
  /** @format date-time */
  criadaEm?: string;
  /** @format date-time */
  expiraEm?: string;
}

export interface MuseSolicitacaoRespostaResponse {
  /** @format uuid */
  solicitacaoId?: string;
  status?: string | null;
  /** @format date-time */
  respondidaEm?: string;
}

export interface MuseToolResponse {
  name?: string | null;
  description?: string | null;
  inputSchema?: string | null;
}

export interface OcorrenciaReembolsoRecorrenteResponse {
  /** @format uuid */
  contaReceberId?: string;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valor?: number;
  statusCodigo?: string | null;
  statusNome?: string | null;
  pagadorNome?: string | null;
  recebedorNome?: string | null;
  emAberto?: boolean;
}

export interface OrcamentoCompetenciaResponse {
  competencia?: string | null;
  /** @format double */
  totalMeta?: number;
  /** @format double */
  totalRealizado?: number;
  /** @format double */
  percentualConsumido?: number | null;
  possuiEstouro?: boolean;
  itens?: OrcamentoItemResponse[] | null;
}

export interface OrcamentoItemResponse {
  /** @format uuid */
  metaId?: string | null;
  /** @format uuid */
  contaGerencialId?: string;
  /** @format uuid */
  contaPaiId?: string | null;
  contaGerencialCodigo?: string | null;
  contaGerencialDescricao?: string | null;
  /** @format double */
  valorMeta?: number | null;
  /** @format double */
  valorRealizado?: number;
  /** @format double */
  percentualConsumido?: number | null;
  estourado?: boolean;
  aceitaLancamentos?: boolean;
}

export interface PagarFaturaRequest {
  /** @format date */
  dataPagamento?: string;
  /** @format uuid */
  contaBancariaPagamentoId?: string;
  observacao?: string | null;
}

export interface ParticipacaoFamiliaResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  meuPapel?: string | null;
  ativa?: boolean;
}

export interface ParticipanteContaRequest {
  /** @format uuid */
  pessoaId?: string;
  /** @format double */
  valor?: number;
}

export interface ParticipanteContaResponse {
  /** @format uuid */
  pessoaId?: string;
  nome?: string | null;
  /** @format double */
  valor?: number;
  /** @format double */
  percentual?: number;
}

export interface PessoaAvulsaResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  status?: PessoaStatus;
  criada?: boolean;
}

export interface PessoaChavePixRequest {
  tipo?: PessoaChavePixTipo;
  chave?: string | null;
  padrao?: boolean;
}

export interface PessoaChavePixResponse {
  tipo?: PessoaChavePixTipo;
  chave?: string | null;
  padrao?: boolean;
}

export interface PessoaContaResumoResponse {
  /** @format uuid */
  id?: string;
  tipo?: string | null;
  descricao?: string | null;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valor?: number;
  status?: string | null;
  direcao?: string | null;
}

export interface PessoaDetalheResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  tipoPessoa?: PessoaTipo;
  cpfCnpj?: string | null;
  email?: string | null;
  telefone?: string | null;
  observacao?: string | null;
  chavesPix?: PessoaChavePixResponse[] | null;
  ativo?: boolean;
  /** @format date-time */
  createdAtUtc?: string;
  /** @format date-time */
  updatedAtUtc?: string;
  ehPagador?: boolean;
  ehRecebedor?: boolean;
  /** @format uuid */
  contaGerencialDespesaId?: string | null;
  /** @format uuid */
  contaGerencialReceitaId?: string | null;
  status?: PessoaStatus;
}

export interface PessoaInativaCandidataResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  status?: PessoaStatus;
  /** @format date */
  ultimaContaEm?: string | null;
  /** @format int32 */
  totalContas?: number;
}

export interface PessoaListResponse {
  items?: PessoaResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: PessoaListSummaryResponse;
}

export interface PessoaListSummaryResponse {
  /** @format int32 */
  total?: number;
  /** @format int32 */
  ativos?: number;
  /** @format int32 */
  inativos?: number;
  /** @format int32 */
  fisicas?: number;
  /** @format int32 */
  juridicas?: number;
  /** @format int32 */
  avulsas?: number;
}

export interface PessoaResumoDirecaoResponse {
  /** @format double */
  pendente?: number;
  /** @format double */
  liquidado?: number;
  /** @format double */
  vencido?: number;
  /** @format int32 */
  quantidade?: number;
}

export interface PessoaResumoFinanceiroResponse {
  /** @format uuid */
  pessoaId?: string;
  nome?: string | null;
  /** @format double */
  totalAPagarPendente?: number;
  /** @format double */
  totalPago?: number;
  /** @format double */
  totalAPagarVencido?: number;
  /** @format int32 */
  quantidadeContasPagar?: number;
  /** @format double */
  totalAReceberPendente?: number;
  /** @format double */
  totalRecebido?: number;
  /** @format double */
  totalAReceberVencido?: number;
  /** @format int32 */
  quantidadeContasReceber?: number;
  /** @format double */
  reembolsoPendente?: number;
  contasRecentes?: PessoaContaResumoResponse[] | null;
  aPagar?: PessoaResumoDirecaoResponse;
  aReceber?: PessoaResumoDirecaoResponse;
}

export interface PessoaResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  tipoPessoa?: PessoaTipo;
  cpfCnpj?: string | null;
  email?: string | null;
  telefone?: string | null;
  ativo?: boolean;
  ehPagador?: boolean;
  ehRecebedor?: boolean;
  /** @format uuid */
  contaGerencialDespesaId?: string | null;
  /** @format uuid */
  contaGerencialReceitaId?: string | null;
  status?: PessoaStatus;
  chavePixPadrao?: PessoaChavePixResponse;
  contaGerencialDespesaNome?: string | null;
  contaGerencialReceitaNome?: string | null;
}

export interface PlanoListResponse {
  items?: PlanoResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
}

export interface PlanoResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  descricao?: string | null;
  /** @format double */
  valorMensal?: number;
  /** @format int32 */
  numParcelas?: number;
  /** @format uuid */
  contaBancariaCaixaId?: string;
  contaBancariaNome?: string | null;
  /** @format uuid */
  formaPagamentoId?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  /** @format int32 */
  parcelasPagas?: number;
  /** @format double */
  totalRetirado?: number;
  /** @format double */
  valorTotal?: number;
  /** @format double */
  totalAcumulado?: number;
  concluido?: boolean;
  cancelado?: boolean;
  /** @format date-time */
  createdAtUtc?: string;
}

export interface PredicaoClassificacaoImportacaoWhatsappResponse {
  /** @format uuid */
  contaGerencialId?: string | null;
  contaGerencialDescricao?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  pagadorNome?: string | null;
  descricaoAjustada?: string | null;
  gerarContaReceber?: boolean;
  marcarComoRecorrente?: boolean;
  /** @format int32 */
  quantidadeOcorrencias?: number;
  /** @format double */
  confiancaHistorico?: number;
}

export interface PreferenciaTipoAlertaResponse {
  tipo?: string | null;
  nome?: string | null;
  descricao?: string | null;
  usaAntecedencia?: boolean;
  ativo?: boolean;
  push?: boolean;
  email?: boolean;
  tela?: boolean;
  antecedenciasDias?: number[] | null;
}

export interface PreferenciasAlertaResponse {
  emailDestinatario?: string | null;
  horariosEnvio?: string[] | null;
  fusoHorario?: string | null;
  personalizado?: boolean;
  tipos?: PreferenciaTipoAlertaResponse[] | null;
}

export interface PreferenciasFaturaResponse {
  descricao?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  rateios?: RateioMemoriaResponse[] | null;
  ehRecorrente?: boolean | null;
  gerarReembolso?: boolean | null;
  reembolsoPagadoresIds?: string[] | null;
  pagadoresAdicionaisIds?: string[] | null;
  /** @format uuid */
  reembolsoFormaPagamentoId?: string | null;
  reembolsoRateios?: RateioMemoriaResponse[] | null;
  origem?: string | null;
  /** @format double */
  confianca?: number | null;
}

export interface PreviaAlteracaoRecorrenciaResponse {
  /** @format uuid */
  contaId?: string;
  /** @format uuid */
  regraRecorrenciaId?: string;
  escopo?: string | null;
  /** @format int32 */
  totalAlteradas?: number;
  /** @format int32 */
  liquidadasIgnoradas?: number;
  /** @format int32 */
  editadasSobrescritas?: number;
  atualizaModelo?: boolean;
  itens?: ItemPreviaAlteracaoRecorrencia[] | null;
  resumo?: string | null;
}

export interface PreviaReembolsoFaturaRequest {
  /** @format uuid */
  contaPagarId?: string | null;
  parcelarIgual?: boolean;
  /** @format double */
  valorTotal?: number;
  pagadoresIds?: string[] | null;
  /** @format date */
  dataVencimento?: string;
}

export interface PreviaReembolsoFaturaResponse {
  /** @format uuid */
  pagadorId?: string;
  pagadorNome?: string | null;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format double */
  valor?: number;
  /** @format date */
  dataVencimento?: string;
}

export interface ProblemDetails {
  type?: string | null;
  title?: string | null;
  /** @format int32 */
  status?: number | null;
  detail?: string | null;
  instance?: string | null;
  [key: string]: any;
}

export interface ProcessarLoteFaturaRequest {
  itens?: ItemLoteFaturaRequest[] | null;
  aceitarLeituraParcial?: boolean;
}

export interface ProcessarLoteFaturaResponse {
  resultados?: ResultadoItemLoteFaturaResponse[] | null;
  sessao?: ConciliacaoFaturaResponse;
}

export interface ProcessarRevisaoFaturaRequest {
  itens?: ItemLoteFaturaRequest[] | null;
  aceitarLeituraParcial?: boolean;
}

export interface ProcessarRevisaoFaturaResponse {
  /** @format int32 */
  total?: number;
  /** @format int32 */
  concluidos?: number;
  /** @format int32 */
  falhas?: number;
  revisaoConcluida?: boolean;
  resultados?: ResultadoItemLoteFaturaResponse[] | null;
  sessao?: ConciliacaoFaturaResponse;
}

export interface PropagacaoReembolsoResponse {
  /** @format uuid */
  grupoReembolsoId?: string;
  escopo?: string | null;
  aplicada?: boolean;
  /** @format int32 */
  totalAlteradas?: number;
  /** @format int32 */
  liquidadasIgnoradas?: number;
  itens?: ItemPropagacaoReembolso[] | null;
  resumo?: string | null;
}

export interface PropagarReembolsoRecorrenteRequest {
  /** @format uuid */
  contaReceberId?: string;
  escopo?: string | null;
  /** @format double */
  valor?: number | null;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  formaPagamentoId?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  /** @format int32 */
  diaVencimento?: number | null;
}

export interface PushSubscriptionResponse {
  /** @format uuid */
  id?: string;
  endpoint?: string | null;
  ativo?: boolean;
}

export interface RascunhoFaturaRequest {
  dados?: any;
  /** @format date-time */
  atualizadoEmUtc?: string;
}

export interface RascunhoFaturaResponse {
  /** @format date-time */
  atualizadoEmUtc?: string;
}

export interface RascunhoLoteItemRequest {
  /** @format uuid */
  itemId?: string;
  dados?: any;
  /** @format date-time */
  atualizadoEmUtc?: string;
}

export interface RateioConciliacaoResponse {
  /** @format uuid */
  contaGerencialId?: string;
  /** @format double */
  valor?: number;
}

export interface RateioMemoriaResponse {
  /** @format uuid */
  contaGerencialId?: string;
  /** @format double */
  proporcao?: number;
}

export interface RateioRequest {
  /** @format uuid */
  contaGerencialId?: string;
  /** @format double */
  valor?: number;
}

export interface RateioResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  contaGerencialId?: string;
  contaGerencialCodigo?: string | null;
  contaGerencialDescricao?: string | null;
  /** @format double */
  valor?: number;
  /** @format double */
  percentual?: number | null;
}

export interface ReabrirFechamentoMensalRequest {
  justificativa?: string | null;
}

export interface RealizarCompraPlanejadaRequest {
  /** @format date */
  dataCompra?: string;
  /** @format date */
  dataVencimento?: string | null;
  /** @format uuid */
  recebedorId?: string;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format uuid */
  cartaoId?: string | null;
  /** @format uuid */
  contaBancariaId?: string | null;
  /** @format int32 */
  quantidadeParcelas?: number;
  numeroDocumento?: string | null;
  descricao?: string | null;
  observacao?: string | null;
  /** @format double */
  valorCompra?: number | null;
}

export interface ReceberImportacaoWhatsappWebhookRequest {
  tipoOrigem?: TipoOrigemImportacaoWhatsappRequest;
  remetente?: string | null;
  textoBruto?: string | null;
  nomeArquivo?: string | null;
  mimeType?: string | null;
  arquivoBase64?: string | null;
}

export interface ReceitaManual {
  titulo?: string | null;
  ferramenta?: string | null;
  json?: string | null;
}

export interface RecorrenciaAvisoResponse {
  /** @format uuid */
  id?: string;
  descricao?: string | null;
  tipoLancamento?: string | null;
  ativa?: boolean;
  avisar?: boolean;
}

export interface RecorrenciaConfigRequest {
  tipoPeriodicidade?: TipoPeriodicidadeRecorrencia;
  tipoDia?: TipoDiaRecorrencia;
  /** @format int32 */
  diaOrdemMensal?: number;
  /** @format date */
  dataInicio?: string | null;
  /** @format date */
  dataFim?: string | null;
  permiteEdicaoOcorrenciaIndividual?: boolean;
  observacao?: string | null;
}

export interface RecorrenciaListItemResponse {
  /** @format uuid */
  id?: string;
  tipoPeriodicidade?: TipoPeriodicidadeRecorrencia;
  tipoDia?: TipoDiaRecorrencia;
  /** @format int32 */
  diaOrdemMensal?: number;
  /** @format date */
  dataInicio?: string;
  /** @format date */
  dataFim?: string | null;
  ativa?: boolean;
  permiteEdicaoOcorrenciaIndividual?: boolean;
  observacao?: string | null;
  contaOrigemTipo?: string | null;
  /** @format uuid */
  contaOrigemId?: string;
  descricao?: string | null;
  /** @format double */
  valorLiquido?: number;
  pessoaNome?: string | null;
  pessoaSecundariaNome?: string | null;
  encerrada?: boolean;
  /** @format uuid */
  pessoaId?: string | null;
  /** @format uuid */
  pessoaSecundariaId?: string | null;
  reembolsoRecorrente?: ReembolsoRecorrenteInfo;
  /** @format uuid */
  grupoReembolsoId?: string | null;
  /** @format uuid */
  recorrenciaDespesaId?: string | null;
  recorrenciaDespesaDescricao?: string | null;
  semResponsavel?: boolean;
}

export interface RecorrenciaListResponse {
  items?: RecorrenciaListItemResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  summary?: RecorrenciaListSummaryResponse;
}

export interface RecorrenciaListSummaryResponse {
  /** @format int32 */
  totalRegistros?: number;
  /** @format double */
  valorTotal?: number;
}

export interface RecorrenciaResponse {
  /** @format uuid */
  id?: string;
  tipoPeriodicidade?: TipoPeriodicidadeRecorrencia;
  tipoDia?: TipoDiaRecorrencia;
  /** @format int32 */
  diaOrdemMensal?: number;
  /** @format date */
  dataInicio?: string;
  /** @format date */
  dataFim?: string | null;
  ativa?: boolean;
  permiteEdicaoOcorrenciaIndividual?: boolean;
  observacao?: string | null;
  encerrada?: boolean;
}

export interface ReembolsoContaPagarResumo {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  recebedorId?: string;
  recebedorNome?: string | null;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format double */
  valorLiquido?: number;
  /** @format date */
  dataVencimento?: string;
  descricao?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  pagadorNome?: string | null;
  /** @format uuid */
  statusContaId?: string | null;
}

export interface ReembolsoContaResumo {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  pagadorId?: string;
  pagadorNome?: string | null;
  /** @format int32 */
  numeroParcela?: number;
  /** @format int32 */
  quantidadeParcelas?: number;
  /** @format double */
  valorLiquido?: number;
  /** @format date */
  dataVencimento?: string;
  descricao?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  recebedorNome?: string | null;
  /** @format uuid */
  statusContaId?: string | null;
}

export interface ReembolsoFaturaConfig {
  parcelarIgual?: boolean;
  /** @format double */
  valorTotal?: number;
  pagadoresIds?: string[] | null;
  /** @format uuid */
  formaPagamentoId?: string;
  /** @format date */
  dataVencimento?: string;
  descricao?: string | null;
  observacao?: string | null;
  rateios?: RateioRequest[] | null;
}

export interface ReembolsoRecorrenteDetalheResponse {
  modelo?: ReembolsoRecorrenteInfo;
  /** @format uuid */
  recorrenciaDespesaId?: string;
  recorrenciaDespesaDescricao?: string | null;
  /** @format double */
  recorrenciaDespesaValor?: number;
  ativa?: boolean;
  encerrada?: boolean;
  /** @format date */
  dataInicio?: string | null;
  /** @format date */
  dataFim?: string | null;
  /** @format uuid */
  proximaContaEmAbertoId?: string | null;
  ocorrencias?: OcorrenciaReembolsoRecorrenteResponse[] | null;
}

export interface ReembolsoRecorrenteInfo {
  /** @format uuid */
  grupoReembolsoId?: string;
  /** @format uuid */
  regraRecorrenciaId?: string;
  /** @format double */
  valorTotal?: number;
  /** @format int32 */
  diaVencimento?: number;
  /** @format int32 */
  deslocamentoMeses?: number;
  competenciaInicial?: string | null;
  pagadoresIds?: string[] | null;
  pagadoresNomes?: string[] | null;
  /** @format uuid */
  recebedorId?: string | null;
  recebedorNome?: string | null;
  /** @format uuid */
  formaPagamentoId?: string;
  contasGerenciaisIds?: string[] | null;
  descricao?: string | null;
}

export interface ReferenciaPessoaResponse {
  tabela?: string | null;
  campo?: string | null;
  rotulo?: string | null;
  /** @format int32 */
  quantidade?: number;
}

export interface RegistrarPushSubscriptionRequest {
  endpoint?: string | null;
  p256dh?: string | null;
  auth?: string | null;
}

export interface RelatorioAlertaInteligenteResponse {
  id?: string | null;
  severidade?: string | null;
  titulo?: string | null;
  descricao?: string | null;
  icone?: string | null;
  /** @format double */
  valor?: number | null;
  /** @format int32 */
  quantidade?: number | null;
}

export interface RelatorioAlertasInteligentesResponse {
  mesReferencia?: string | null;
  itens?: RelatorioAlertaInteligenteResponse[] | null;
}

export interface RelatorioDreLinhaResponse {
  /** @format uuid */
  contaGerencialId?: string;
  codigo?: string | null;
  descricao?: string | null;
  /** @format double */
  valor?: number;
  /** @format double */
  percentual?: number | null;
}

export interface RelatorioDreResponse {
  mesReferencia?: string | null;
  baseData?: string | null;
  receitas?: RelatorioDreLinhaResponse[] | null;
  /** @format double */
  totalReceitas?: number;
  despesas?: RelatorioDreLinhaResponse[] | null;
  /** @format double */
  totalDespesas?: number;
  /** @format double */
  resultado?: number;
}

export interface RelatorioInadimplenciaFaixaResponse {
  faixa?: string | null;
  /** @format int32 */
  quantidade?: number;
  /** @format double */
  valor?: number;
}

export interface RelatorioInadimplenciaItemResponse {
  /** @format uuid */
  id?: string;
  tipo?: string | null;
  descricao?: string | null;
  pessoa?: string | null;
  /** @format date */
  dataVencimento?: string;
  /** @format double */
  valor?: number;
  statusNome?: string | null;
  /** @format int32 */
  diasAtraso?: number;
  faixa?: string | null;
}

export interface RelatorioInadimplenciaResponse {
  mesReferencia?: string | null;
  /** @format date */
  dataReferencia?: string;
  /** @format int32 */
  quantidade?: number;
  /** @format double */
  valorTotal?: number;
  /** @format int32 */
  maiorAtrasoDias?: number;
  faixas?: RelatorioInadimplenciaFaixaResponse[] | null;
  itens?: RelatorioInadimplenciaItemResponse[] | null;
}

export interface RemoverPushSubscriptionDoDispositivoRequest {
  endpoint?: string | null;
}

export interface RenomearFamiliaRequest {
  nome?: string | null;
}

export interface ResponderMuseSolicitacaoRequest {
  /** @format uuid */
  solicitacaoId?: string;
  completionJson?: string | null;
}

export interface RestaurarLixeiraRequest {
  itens?: ItemRestaurarRequest[] | null;
  atomico?: boolean | null;
}

export interface ResultadoItemLoteFaturaResponse {
  /** @format uuid */
  itemId?: string;
  ok?: boolean;
  erro?: string | null;
}

export interface ResultadoRascunhoLoteResponse {
  /** @format uuid */
  itemId?: string;
  ok?: boolean;
  /** @format date-time */
  atualizadoEmUtc?: string | null;
  erro?: string | null;
  conflito?: boolean;
}

export interface RetirarDinheiroRequest {
  /** @format double */
  valor?: number;
}

export interface RetomarImportacaoFaturaRequest {
  /** @format uuid */
  cartaoId?: string | null;
  senha?: string | null;
}

export interface RevisaoFaturaResumoResponse {
  /** @format uuid */
  id?: string;
  nomeArquivo?: string | null;
  status?: string | null;
  /** @format date-time */
  criadoEmUtc?: string;
  /** @format int32 */
  totalItens?: number;
  /** @format int32 */
  itensConciliados?: number;
}

export interface RevisarItemImportadoWhatsappRequest {
  observacao?: string | null;
  descricaoAjustada?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format date */
  dataVencimentoContaReceber?: string | null;
  gerarContaReceber?: boolean;
  marcarComoRecorrente?: boolean;
}

export interface SalvarConfiguracaoLlmRequest {
  provider?: string | null;
  baseUrl?: string | null;
  fastModel?: string | null;
  reasoningModel?: string | null;
  /** @format int32 */
  maxTokens?: number;
  enabled?: boolean;
  chave?: string | null;
  limparChave?: boolean;
}

export interface SalvarConfiguracaoNotificacaoRequest {
  emailAtivo?: boolean;
  emailDestinatario?: string | null;
  emailVencimento?: boolean;
  /** @format int32 */
  emailDiasAntecedencia?: number;
  emailLimiteCategoria?: boolean;
  pushAtivo?: boolean;
  pushVencimento?: boolean;
  /** @format int32 */
  pushDiasAntecedencia?: number;
  pushLimiteCategoria?: boolean;
}

export interface SalvarPreferenciaTipoAlertaRequest {
  tipo?: string | null;
  ativo?: boolean;
  push?: boolean;
  email?: boolean;
  tela?: boolean;
  antecedenciasDias?: number[] | null;
}

export interface SalvarPreferenciasAlertaRequest {
  emailDestinatario?: string | null;
  horariosEnvio?: string[] | null;
  fusoHorario?: string | null;
  tipos?: SalvarPreferenciaTipoAlertaRequest[] | null;
}

export interface SalvarRascunhosFaturaRequest {
  itens?: RascunhoLoteItemRequest[] | null;
}

export interface SalvarRascunhosFaturaResponse {
  resultados?: ResultadoRascunhoLoteResponse[] | null;
}

export interface SecaoIndiceManual {
  chave?: string | null;
  titulo?: string | null;
}

export interface SecaoManual {
  chave?: string | null;
  titulo?: string | null;
  markdown?: string | null;
}

export interface SeedPlanoInicialResponse {
  /** @format int32 */
  contasCriadas?: number;
}

export interface SelecionarFamiliaResponse {
  sessao?: AuthTokenResponse;
}

export interface SugestaoItemConciliacaoResponse {
  /** @format uuid */
  itemId?: string;
  descricao?: string | null;
  /** @format uuid */
  recebedorId?: string | null;
  /** @format uuid */
  pagadorId?: string | null;
  /** @format uuid */
  contaGerencialId?: string | null;
  /** @format double */
  confianca?: number;
  origem?: string | null;
  baixaConfianca?: boolean;
  motivoBaixaConfianca?: string | null;
  categoriaSugeridaNova?: string | null;
  recebedorSugeridoNovo?: string | null;
}

export interface SugestaoPromocaoPessoaResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  /** @format int32 */
  contasUltimos90Dias?: number;
  /** @format int32 */
  totalContas?: number;
}

export interface SugestoesConciliacaoResponse {
  sugestoes?: SugestaoItemConciliacaoResponse[] | null;
}

export interface TransferenciaListResponse {
  items?: TransferenciaResumoResponse[] | null;
  /** @format int32 */
  page?: number;
  /** @format int32 */
  pageSize?: number;
  /** @format int32 */
  totalItems?: number;
  /** @format int32 */
  totalPages?: number;
  /** @format double */
  totalTransferido?: number;
}

export interface TransferenciaResumoResponse {
  /** @format uuid */
  id?: string;
  /** @format uuid */
  contaBancariaOrigemId?: string;
  origemNome?: string | null;
  /** @format uuid */
  contaBancariaDestinoId?: string;
  destinoNome?: string | null;
  /** @format double */
  valor?: number;
  /** @format date */
  dataTransferencia?: string;
  descricao?: string | null;
  cancelada?: boolean;
  /** @format date-time */
  createdAtUtc?: string;
}

export interface UpsertMetaOrcamentoRequest {
  /** @format uuid */
  contaGerencialId?: string;
  competencia?: string | null;
  /** @format double */
  valorMeta?: number;
}

export interface UsarPessoaAvulsaRequest {
  nome?: string | null;
  comoPagador?: boolean;
  comoRecebedor?: boolean;
  tipoPessoa?: PessoaTipo;
}

export interface UsuarioAutenticadoResponse {
  /** @format uuid */
  id?: string;
  email?: string | null;
  nome?: string | null;
  avatarUrl?: string | null;
  workspace?: WorkspaceResumoResponse;
  familia?: FamiliaResumoResponse;
}

export interface VapidPublicKeyResponse {
  publicKey?: string | null;
}

export interface VincularItemFaturaRequest {
  /** @format uuid */
  contaPagarId?: string;
  /** @format double */
  valorEsperadoSistema?: number;
  usarValorFatura?: boolean;
  aprender?: boolean;
  camposParaAprender?: string[] | null;
  reembolso?: ReembolsoFaturaConfig;
  aceitarParcelaDivergente?: boolean;
}

export interface WhatsappAlertasRequest {
  receberVencimento?: boolean;
  /** @format int32 */
  diasAntecedenciaVencimento?: number;
  receberLimiteCategoria?: boolean;
  receberLimiteResponsavel?: boolean;
}

export interface WhatsappAlertasResponse {
  receberVencimento?: boolean;
  /** @format int32 */
  diasAntecedenciaVencimento?: number;
  receberLimiteCategoria?: boolean;
  receberLimiteResponsavel?: boolean;
}

export interface WhatsappBridgeQrResponse {
  status?: string | null;
  qr?: string | null;
}

export interface WhatsappMensagemInboundRequest {
  telefone?: string | null;
  tipo?: string | null;
  texto?: string | null;
  midiaBase64?: string | null;
  mimeType?: string | null;
  messageId?: string | null;
  /** @format date-time */
  timestamp?: string;
}

export interface WhatsappMensagemInboundResponse {
  respostas?: WhatsappRespostaDto[] | null;
}

export interface WhatsappPerfilResponse {
  telefone?: string | null;
  ativo?: boolean;
  /** @format date-time */
  verificadoEm?: string | null;
  verificacaoPendente?: boolean;
}

export interface WhatsappRegistrarRequest {
  telefone?: string | null;
}

export interface WhatsappRespostaDto {
  tipo?: string | null;
  conteudo?: string | null;
  opcoes?: string[] | null;
  midiaBase64?: string | null;
  mimeType?: string | null;
  nomeArquivo?: string | null;
}

export interface WorkspaceResumoResponse {
  /** @format uuid */
  id?: string;
  nome?: string | null;
  papel?: string | null;
}
