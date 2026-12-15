import { apiClient } from './api-client';

export type RecursoLote = 'pessoas' | 'contas-gerenciais' | 'recorrencias' | 'contas-pagar' | 'contas-receber';

export type ItemLoteRequest = { acao: string; id?: string | null; dados?: Record<string, unknown> | null };

export type StatusItemLote = 'ok' | 'recusado' | 'erro';

export type ItemLoteResponse = {
  indice: number;
  status: StatusItemLote;
  id?: string | null;
  motivo?: string | null;
  detalhe?: string | null;
};

export type LoteResponse = {
  operacaoId?: string | null;
  simulado: boolean;
  atomico: boolean;
  total: number;
  ok: number;
  recusados: number;
  erros: number;
  itens: ItemLoteResponse[];
};

export type TipoLixeira = 'conta_pagar' | 'conta_receber' | 'item_fatura' | 'pessoa' | 'categoria' | 'recorrencia';

export type ItemLixeira = {
  tipo: TipoLixeira;
  id: string;
  descricao: string;
  valor?: number | null;
  excluidoEmUtc: string;
  expiraEmUtc: string;
  diasRestantes: number;
  dependentes: number;
};

export type LixeiraLista = { itens: ItemLixeira[]; total: number; pagina: number; tamanhoPagina: number };

export const OPERACAO_HEADER = 'x-operacao-id';

/** Lê o id da operação desfazível devolvido pela API num cabeçalho de resposta. */
export function lerOperacaoId(headers: unknown): string | null {
  if (!headers || typeof headers !== 'object') return null;
  const record = headers as Record<string, unknown> & { get?: (name: string) => unknown };
  const value = typeof record.get === 'function' ? record.get(OPERACAO_HEADER) : record[OPERACAO_HEADER];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export const loteApi = {
  async executar(recurso: RecursoLote, itens: ItemLoteRequest[], opcoes: { simular: boolean; atomico?: boolean }) {
    const response = await apiClient.post<LoteResponse>(
      `/${recurso}/lote`,
      { itens, atomico: opcoes.atomico ?? false },
      { params: opcoes.simular ? { simular: true } : undefined }
    );
    return response.data;
  },
  async excluir(recurso: 'contas-pagar' | 'contas-receber' | 'contas-gerenciais' | 'recorrencias', id: string) {
    const response = await apiClient.delete(`/${recurso}/${id}`);
    return lerOperacaoId(response.headers);
  },
  async listarLixeira(params: { tipo?: TipoLixeira; pagina?: number; tamanhoPagina?: number } = {}) {
    const response = await apiClient.get<LixeiraLista>('/lixeira', { params });
    return response.data;
  },
  async restaurar(itens: { tipo: TipoLixeira; id: string }[], opcoes: { simular?: boolean; atomico?: boolean } = {}) {
    const response = await apiClient.post<LoteResponse>(
      '/lixeira/restaurar',
      { itens, atomico: opcoes.atomico ?? false },
      { params: opcoes.simular ? { simular: true } : undefined }
    );
    return response.data;
  },
  async desfazer(operacaoId: string) {
    const response = await apiClient.post<{ operacaoId: string; revertidos: number; mensagem: string }>(
      `/operacoes/${operacaoId}/desfazer`
    );
    return response.data;
  }
};
