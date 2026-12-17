import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';
import type { CriarReembolsoPayload, ModoDivisaoConta, RecorrenciaPayload } from './financeiro';

export type ReembolsoFatura = Omit<CriarReembolsoPayload, 'contaOrigemId'>;
export type VincularItemFatura = Omit<
  ApiContract<Api.VincularItemFaturaRequest, 'reembolso', 'aprender' | 'camposParaAprender' | 'reembolso' | 'aceitarParcelaDivergente'>,
  'reembolso'
> & { reembolso?: ReembolsoFatura | null };
export type ContaConciliacao = Omit<ApiContract<Api.ContaConciliacaoResponse, 'pagadorId' | 'regraRecorrenciaId' | 'grupoReembolsoId'>, 'rateios'> & {
  rateios: ApiContract<Api.RateioConciliacaoResponse>[];
};

/** De onde veio o preenchimento automático de um item. */
export type OrigemPreenchimento = 'memoria' | 'historico' | 'ia' | 'cadastro';

type RateioMemoria = ApiContract<Api.RateioMemoriaResponse>;
export type PreferenciasFatura = {
  descricao: string | null;
  pagadorId: string | null;
  recebedorId: string | null;
  rateios: RateioMemoria[] | null;
  ehRecorrente: boolean | null;
  gerarReembolso: boolean | null;
  reembolsoPagadoresIds: string[] | null;
  pagadoresAdicionaisIds: string[] | null;
  reembolsoFormaPagamentoId?: string | null;
  reembolsoRateios?: RateioMemoria[] | null;
  origem?: string | null;
  confianca?: number | null;
};
export type SugestaoItemConciliacao = Omit<
  ApiContract<
    Api.SugestaoItemConciliacaoResponse,
    'descricao' | 'recebedorId' | 'pagadorId' | 'contaGerencialId' | 'origem' | 'motivoBaixaConfianca' | 'categoriaSugeridaNova' | 'recebedorSugeridoNovo',
    'origem' | 'baixaConfianca' | 'motivoBaixaConfianca' | 'categoriaSugeridaNova' | 'recebedorSugeridoNovo'
  >,
  never
>;
export type CandidatoConciliacao = ApiContract<Api.CandidatoConciliacaoResponse, never, 'parcelamentoDivergente'>;
export type ItemFaturaConciliacao = Omit<
  ApiContract<
    Api.ItemFaturaConciliacaoResponse,
    'contaPagarVinculadaId' | 'valorAnteriorSistema' | 'preferencias' | 'sugestao' | 'pagadorSugeridoId' | 'origemPagador',
    'preferencias' | 'rascunho' | 'atualizadoEmUtc' | 'sugestao' | 'pagadorSugeridoId' | 'origemPagador'
  >,
  'preferencias' | 'rascunho' | 'candidatos' | 'sugestao'
> & {
  preferencias?: PreferenciasFatura | null;
  rascunho?: unknown;
  sugestao?: SugestaoItemConciliacao | null;
  candidatos: CandidatoConciliacao[];
};
export type ConciliacaoFatura = Omit<
  ApiContract<
    Api.ConciliacaoFaturaResponse,
    'avisoLeitura' | 'totalDocumento' | 'cartaoId' | 'pagadorPadraoId' | 'diferencaLeitura',
    'avisoLeitura' | 'totalDocumento' | 'cartaoId' | 'pagadorPadraoId' | 'leituraParcial' | 'diferencaLeitura' | 'leituraParcialAceita'
  >,
  'itens' | 'contasSistema'
> & {
  itens: ItemFaturaConciliacao[];
  contasSistema: ContaConciliacao[];
};
export type CriarItemFatura = Omit<
  ApiContract<Api.CriarItemFaturaRequest, 'pagadorId' | 'observacao'>,
  'rateios' | 'recorrencia' | 'reembolso' | 'pagadoresAdicionaisIds' | 'valoresPorPagador' | 'modoDivisao'
> & {
  rateios: ApiContract<Api.RateioRequest>[];
  recorrencia: RecorrenciaPayload | null;
  reembolso: ReembolsoFatura | null;
  pagadoresAdicionaisIds?: string[];
  valoresPorPagador?: number[];
  /** Enviado sempre que há 2+ pagadores: uma conta por pessoa ou conta única. */
  modoDivisao?: ModoDivisaoConta;
};
export type RevisaoFaturaResumo = ApiContract<Api.RevisaoFaturaResumoResponse, never, 'criadoEmUtc'>;
export type SugestoesConciliacao = { sugestoes: SugestaoItemConciliacao[] };

// ── Confirmação e rascunhos em lote ──────────────────────────────────────────

export type ItemLoteFatura =
  | { itemId: string; acao: 'vincular'; vincular: VincularItemFatura }
  | { itemId: string; acao: 'criar'; criar: CriarItemFatura }
  | { itemId: string; acao: 'ignorar' };
export type ProcessarLoteFatura = { aceitarLeituraParcial?: boolean; itens: ItemLoteFatura[] };
export type ResultadoItemLote = { itemId: string; ok: boolean; erro: string | null };
export type ResultadoLoteFatura = { resultados: ResultadoItemLote[]; sessao: ConciliacaoFatura };

export type RascunhoLoteItem = { itemId: string; dados: unknown; atualizadoEmUtc: string };
export type ResultadoRascunhoLote = { itemId: string; ok: boolean; atualizadoEmUtc: string | null; erro: string | null; conflito: boolean };
export type ResultadoRascunhosLote = { resultados: ResultadoRascunhoLote[] };

// ── Envio do arquivo (importação) ────────────────────────────────────────────

export type StatusImportacaoFatura = 'processando' | 'concluida' | 'aguardandoCartao' | 'aguardandoSenha' | 'falhou';
export type EtapaImportacaoFatura = 'fila' | 'leitura' | 'deteccao' | 'sugestoes' | 'concluida';
export type CartaoImportacao = { id: string; nome: string; bandeira?: string | null; numeroFinal?: string | null; pagadorPadraoId?: string | null };
export type AmbiguidadeImportacao = {
  motivo: string;
  mensagem: string;
  finaisNoArquivo: string[];
  cartoes: CartaoImportacao[];
};
export type ErroImportacaoFatura = { codigo: string; mensagem: string };
export type ImportacaoFatura = {
  id: string;
  status: StatusImportacaoFatura;
  etapa: EtapaImportacaoFatura;
  nomeArquivo: string;
  faturaId: string | null;
  conciliacaoId: string | null;
  cartaoDetectado: CartaoImportacao | null;
  criterioCartao?: string | null;
  vencimentoDetectado: string | null;
  vencimentoInferido?: boolean;
  faturaCriada?: boolean;
  sessaoReutilizada?: boolean;
  statusFatura?: string | null;
  totalItens: number;
  leituraParcial?: boolean;
  diferencaLeitura?: number | null;
  ambiguidade: AmbiguidadeImportacao | null;
  erro: ErroImportacaoFatura | null;
  avisos: string[];
};
export type RetomarImportacaoFatura = { cartaoId?: string | null; senha?: string | null };
export type EnviarImportacaoOpcoes = { cartaoId?: string; faturaId?: string; senha?: string };

/** Confirmação da revisão numa operação só (`POST …/revisao`), a mesma do MCP `processar_revisao_fatura`. */
export type ProcessarRevisaoFatura = ProcessarLoteFatura;
export type ResultadoRevisaoFatura = ResultadoLoteFatura & {
  total?: number;
  concluidos?: number;
  falhas?: number;
  revisaoConcluida?: boolean;
};
