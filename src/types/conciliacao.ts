import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

/*
 * API-08: modelos de TELA, não contratos. `services/http/conciliacoes-api.ts` os monta a partir de
 * `Api.ConciliacaoResumoResponse`/`Api.ConciliacaoDetalheResponse` (gerados), então renomear um campo
 * no backend quebra a compilação do mapeamento em vez de chegar vazio na tela.
 */
export type StatusConciliacao = 'Pendente' | 'EmAndamento' | 'Concluida';
export type StatusItemConciliacao = 'Pendente' | 'Conciliado' | 'Ignorado';

export type ConciliacaoResumo = {
  id: string;
  nomeArquivo: string;
  contaBancariaId: string;
  contaBancariaNome: string;
  periodoInicio: string;
  periodoFim: string;
  totalItens: number;
  itensConciliados: number;
  status: StatusConciliacao;
  dataCriacao: string;
};

export type SugestaoConciliacao = {
  movimentacaoId: string;
  score: number;
};

export type ItemConciliacao = {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  tipo: 'Credito' | 'Debito';
  status: StatusItemConciliacao;
  movimentacaoVinculadaId: string | null;
  movimentacaoVinculadaDescricao: string | null;
  sugestao: SugestaoConciliacao | null;
};

export type ConciliacaoDetalhe = {
  id: string;
  nomeArquivo: string;
  contaBancariaId: string;
  contaBancariaNome: string;
  periodoInicio: string;
  periodoFim: string;
  totalItens: number;
  itensConciliados: number;
  itensIgnorados: number;
  itensPendentes: number;
  status: StatusConciliacao;
  itens: ItemConciliacao[];
  /** Linhas do arquivo que a importação descartou (sem data/valor legível, duplicadas etc.). */
  linhasIgnoradas: number;
};

export type ConciliarItemPayload = ApiContract<Api.ConciliarItemRequest, 'movimentacaoId'>;

export type PagedConciliacoes = {
  items: ConciliacaoResumo[];
  totalCount: number;
  page: number;
  pageSize: number;
};