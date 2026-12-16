import type { PreviaReembolsoFaturaRequest, PreviaReembolsoFaturaResponse } from '../../types/generated/api';
import { apiClient } from './api-client';
import type {
  ConciliacaoFatura,
  EnviarImportacaoOpcoes,
  ImportacaoFatura,
  ProcessarLoteFatura,
  ProcessarRevisaoFatura,
  RascunhoLoteItem,
  ResultadoLoteFatura,
  ResultadoRascunhosLote,
  ResultadoRevisaoFatura,
  RetomarImportacaoFatura,
  RevisaoFaturaResumo,
  SugestoesConciliacao
} from '../../types/conciliacao-fatura';

/** Limites do backend: PDF até 20 MB (SEG-20); CSV, TXT e OFX até 5 MB. */
export const MAX_PDF_FATURA_MB = 20;
export const MAX_TEXTO_FATURA_MB = 5;
export const EXTENSOES_FATURA = ['.pdf', '.csv', '.txt', '.ofx'] as const;
/** Valor do atributo `accept` do seletor de arquivos. */
export const ACCEPT_FATURA = '.pdf,.csv,.txt,.ofx,application/pdf,text/csv,text/plain,application/x-ofx';
/** O backend aceita entre 1 e 100 itens por chamada, na confirmação e nos rascunhos. */
export const MAX_ITENS_POR_LOTE = 100;

/**
 * Confere o arquivo antes do envio (extensão, vazio e tamanho) com as mesmas mensagens do
 * servidor. Devolve o texto do problema, ou `null` quando o arquivo pode ser enviado.
 */
export function validarArquivoFatura(arquivo: Pick<File, 'name' | 'size'>): string | null {
  const nome = arquivo.name.toLowerCase();
  const extensao = EXTENSOES_FATURA.find((ext) => nome.endsWith(ext));
  if (!extensao) return 'Envie a fatura em PDF, CSV ou OFX.';
  if (arquivo.size === 0) return 'Arquivo vazio.';
  const limiteMb = extensao === '.pdf' ? MAX_PDF_FATURA_MB : MAX_TEXTO_FATURA_MB;
  if (arquivo.size > limiteMb * 1024 * 1024) {
    return extensao === '.pdf' ? `O PDF deve ter até ${limiteMb} MB.` : `Arquivos CSV e OFX devem ter até ${limiteMb} MB.`;
  }
  return null;
}

const base = (faturaId: string, id: string) => `/faturas/${faturaId}/conciliacoes/${id}`;

export const conciliacaoFaturaApi = {
  // ── Envio: enviar → consultar o estado → (retomar) ──
  /** `202` com o `id` do envio em `processando`; a revisão só existe quando o estado chega a `concluida`. */
  enviar: async (arquivo: File, opcoes: EnviarImportacaoOpcoes = {}) => {
    const form = new FormData();
    form.append('arquivo', arquivo);
    if (opcoes.senha) form.append('senha', opcoes.senha);
    if (opcoes.cartaoId) form.append('cartaoId', opcoes.cartaoId);
    if (opcoes.faturaId) form.append('faturaId', opcoes.faturaId);
    // A tela mostra a mensagem do servidor ao lado do arquivo: sem o toast global duplicado.
    return (await apiClient.post<ImportacaoFatura>('/faturas/importacoes', form, { _silentError: true })).data;
  },
  obterImportacao: async (id: string) =>
    (await apiClient.get<ImportacaoFatura>(`/faturas/importacoes/${id}`, { _silentError: true })).data,
  retomar: async (id: string, request: RetomarImportacaoFatura) =>
    (await apiClient.post<ImportacaoFatura>(`/faturas/importacoes/${id}/retomar`, request, { _silentError: true })).data,
  /**
   * Cancela um envio que ainda não terminou. O servidor devolve o envio como `falhou` com
   * `erro.codigo = IMPORTACAO_CANCELADA`; `422` quando ele já terminou por conta própria.
   */
  cancelarImportacao: async (id: string) =>
    (await apiClient.post<ImportacaoFatura>(`/faturas/importacoes/${id}/cancelar`, undefined, { _silentError: true })).data,

  // ── Revisão ──
  listar: async (faturaId: string) => (await apiClient.get<RevisaoFaturaResumo[]>(`/faturas/${faturaId}/conciliacoes`)).data,
  obter: async (faturaId: string, id: string) => (await apiClient.get<ConciliacaoFatura>(base(faturaId, id))).data,
  /** Vincula, cria e ignora vários itens numa chamada. O HTTP é 200 mesmo com itens em erro: olhar `ok` por item. */
  processarLote: async (faturaId: string, id: string, request: ProcessarLoteFatura) =>
    (await apiClient.post<ResultadoLoteFatura>(`${base(faturaId, id)}/itens/lote`, request, { timeout: 120_000, _silentError: true })).data,
  /**
   * Confirma a revisão numa operação só do servidor (a mesma do MCP `processar_revisao_fatura`): sem limite de
   * itens, blocos no servidor, leitura parcial exige aceite. HTTP 200 mesmo com itens em erro: olhar `ok` por item.
   */
  processarRevisao: async (faturaId: string, id: string, request: ProcessarRevisaoFatura) =>
    (await apiClient.post<ResultadoRevisaoFatura>(`${base(faturaId, id)}/revisao`, request, { timeout: 300_000, _silentError: true })).data,
  salvarRascunhos: async (faturaId: string, id: string, itens: RascunhoLoteItem[]) =>
    (await apiClient.put<ResultadoRascunhosLote>(`${base(faturaId, id)}/rascunhos`, { itens }, { _silentError: true })).data,
  aceitarLeituraParcial: async (faturaId: string, id: string) => {
    await apiClient.post(`${base(faturaId, id)}/aceitar-leitura-parcial`);
  },
  sugerir: async (faturaId: string, id: string) =>
    (await apiClient.post<SugestoesConciliacao>(`${base(faturaId, id)}/sugerir`, null, { timeout: 120_000 })).data,
  previaReembolso: async (faturaId: string, id: string, itemId: string, request: PreviaReembolsoFaturaRequest) =>
    (await apiClient.post<PreviaReembolsoFaturaResponse[]>(`${base(faturaId, id)}/itens/${itemId}/previa-reembolso`, request)).data
};
