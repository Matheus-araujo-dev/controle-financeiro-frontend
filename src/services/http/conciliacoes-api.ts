import { apiClient } from './api-client';
import { cadastrosApi } from './cadastros-api';
import type {
  ConciliacaoResumoResponse,
  ConciliacaoResumoResponsePagedResult,
  ConciliacaoDetalheResponse,
  MovimentacaoConciliacaoResponse
} from '../../types/generated/api';
import type {
  ConciliacaoDetalhe,
  ConciliacaoResumo,
  ConciliarItemPayload,
  CriarLancamentoItemExtratoPayload,
  LancamentoItemExtrato,
  MovimentacaoConciliacao,
  PagedConciliacoes
} from '../../types/conciliacao';

function movimentacao(dto?: MovimentacaoConciliacaoResponse | null): MovimentacaoConciliacao | null {
  if (!dto?.id) return null;
  return { id: dto.id, data: dto.data ?? '', valor: dto.valor ?? 0, tipo: dto.tipo === 'Entrada' ? 'Entrada' : 'Saida',
    descricao: dto.descricao ?? '', statusCodigo: dto.statusCodigo ?? null, statusNome: dto.statusNome ?? null };
}

function status(value?: string | null) {
  return value === 'EmRevisao' ? 'EmAndamento' as const : value === 'Concluida' ? 'Concluida' as const : 'Pendente' as const;
}
function resumo(dto: ConciliacaoResumoResponse): ConciliacaoResumo {
  return { id: dto.id!, nomeArquivo: dto.nomeArquivo!, contaBancariaId: dto.contaBancariaId!, contaBancariaNome: dto.contaBancariaNome || CONTA_REMOVIDA,
    periodoInicio: dto.dataInicio!, periodoFim: dto.dataFim!, dataCriacao: dto.criadoEmUtc!, totalItens: dto.totalItens!,
    itensConciliados: dto.itensConciliados!, status: status(dto.status) };
}
export const CONTA_REMOVIDA = 'Conta removida';

/**
 * Nome da conta bancária do detalhe (o detalhe ainda não traz `contaBancariaNome`; a listagem
 * paginada já traz). Uma conta que falhe (404, sem acesso) vira "Conta removida".
 */
async function nomesDasContas(ids: string[]) {
  const unicos = [...new Set(ids)];
  const resultados = await Promise.allSettled(unicos.map(id => cadastrosApi.contasBancarias.obterPorId(id)));
  return new Map(unicos.map((id, index) => {
    const resultado = resultados[index];
    return [id, resultado.status === 'fulfilled' && resultado.value?.nome ? resultado.value.nome : CONTA_REMOVIDA] as const;
  }));
}
async function detalhe(dto: ConciliacaoDetalheResponse): Promise<ConciliacaoDetalhe> {
  const nomes = await nomesDasContas([dto.contaBancariaId!]);
  const itens = (dto.itens ?? []).map(item => ({ id: item.id!, data: item.data!, descricao: item.descricao!, valor: item.valor!,
    tipo: (item.valor! < 0 ? 'Debito' : 'Credito') as 'Debito' | 'Credito',
    status: item.status as ConciliacaoDetalhe['itens'][number]['status'], movimentacaoVinculadaId: item.movimentacaoVinculadaId ?? null,
    movimentacaoVinculada: movimentacao(item.movimentacaoVinculada),
    sugestao: item.sugestaoMovimentacaoId
      ? { movimentacaoId: item.sugestaoMovimentacaoId, score: item.scoreSugestao ?? 0, movimentacao: movimentacao(item.sugestaoMovimentacao) }
      : null
  }));
  return { id: dto.id!, nomeArquivo: dto.nomeArquivo!, contaBancariaId: dto.contaBancariaId!, contaBancariaNome: nomes.get(dto.contaBancariaId!)!,
    periodoInicio: dto.dataInicio!, periodoFim: dto.dataFim!, totalItens: dto.totalItens!, itensConciliados: dto.itensConciliados!,
    itensIgnorados: itens.filter(i => i.status === 'Ignorado').length, itensPendentes: itens.filter(i => i.status === 'Pendente').length,
    status: status(dto.status), itens, linhasIgnoradas: dto.linhasIgnoradas ?? 0 };
}
export const conciliacoesApi = {
  // PERF-08: paginação e busca (nome do arquivo) no servidor; o nome da conta vem na resposta.
  listar: async (params: { page: number; pageSize: number; search?: string }): Promise<PagedConciliacoes> => {
    const busca = params.search?.trim();
    const { data } = await apiClient.get<ConciliacaoResumoResponsePagedResult>('/conciliacoes/paginado', {
      params: { page: params.page, pageSize: params.pageSize, ...(busca ? { busca } : {}) }
    });
    return { items: (data.items ?? []).map(resumo), totalCount: data.totalItems ?? 0, page: data.page ?? params.page, pageSize: data.pageSize ?? params.pageSize };
  },
  obterPorId: async (id: string) => detalhe((await apiClient.get<ConciliacaoDetalheResponse>(`/conciliacoes/${id}`)).data),
  criar: async (contaBancariaId: string, arquivo: File) => {
    const formData = new FormData();
    formData.append('contaBancariaId', contaBancariaId); formData.append('arquivo', arquivo);
    return detalhe((await apiClient.post<ConciliacaoDetalheResponse>('/conciliacoes', formData)).data);
  },

  conciliarItem: async (conciliacaoId: string, itemId: string, payload: ConciliarItemPayload) => {
    const response = await apiClient.post<void>(
      `/conciliacoes/${conciliacaoId}/itens/${itemId}/conciliar`,
      payload
    );
    return response.data;
  },

  /** UX-W-22: débito vira conta a pagar e crédito conta a receber, já liquidadas e conciliadas com o item. */
  criarLancamento: async (conciliacaoId: string, itemId: string, payload: CriarLancamentoItemExtratoPayload) =>
    (await apiClient.post<LancamentoItemExtrato>(`/conciliacoes/${conciliacaoId}/itens/${itemId}/criar-lancamento`, payload)).data,

  /** Movimentações que podem ser vinculadas ao item: mesma janela da sugestão automática (backend). */
  candidatos: async (conciliacaoId: string, itemId: string): Promise<MovimentacaoConciliacao[]> =>
    ((await apiClient.get<MovimentacaoConciliacaoResponse[]>(`/conciliacoes/${conciliacaoId}/itens/${itemId}/candidatos`)).data ?? [])
      .map((m) => movimentacao(m))
      .filter((m): m is MovimentacaoConciliacao => m !== null),

  /** Desfaz a conciliação (ou o "ignorar") do item: volta a pendente e solta a movimentação. */
  desfazerItem: async (conciliacaoId: string, itemId: string) =>
    (await apiClient.post<void>(`/conciliacoes/${conciliacaoId}/itens/${itemId}/desfazer`)).data,

  ignorarItem: async (conciliacaoId: string, itemId: string) => {
    const response = await apiClient.post<void>(
      `/conciliacoes/${conciliacaoId}/itens/${itemId}/ignorar`
    );
    return response.data;
  }
};