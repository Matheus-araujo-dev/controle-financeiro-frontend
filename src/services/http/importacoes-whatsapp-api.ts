import { apiClient } from './api-client';
import { downloadBlob } from '../../shared/export/workbook';
import type {
  AprovarImportacaoWhatsappPayload,
  ImportacaoWhatsappDetalhe,
  ImportacaoWhatsappResumo,
  ImportacoesWhatsappFilters,
  PagedImportacoesWhatsapp,
  RevisarItemImportadoPayload
} from '../../types/importacoes-whatsapp';

async function getPaged<T>(url: string, params: Record<string, unknown>) {
  const response = await apiClient.get<PagedImportacoesWhatsapp<T>>(url, { params });
  return response.data;
}

async function getById<T>(url: string) {
  const response = await apiClient.get<T>(url);
  return response.data;
}

async function post<T>(url: string, payload?: unknown, timeout?: number) {
  const response = timeout ? await apiClient.post<T>(url, payload, { timeout }) : await apiClient.post<T>(url, payload);
  return response.data;
}

/** Nome do arquivo do `Content-Disposition` (prefere `filename*` em UTF-8); nulo se não vier. */
export function nomeDoContentDisposition(header: unknown): string | null {
  if (typeof header !== 'string') return null;
  const utf8 = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1].trim());
    } catch {
      /* segue para o filename simples */
    }
  }
  const simples = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return simples ? simples[1].trim() : null;
}

/** Reprocessar chama a IA de novo: o mesmo limite das outras chamadas ao agente (API-07). */
const AI_TIMEOUT_MS = 120_000;

export const importacoesWhatsappApi = {
  listar: (params: ImportacoesWhatsappFilters) => getPaged<ImportacaoWhatsappResumo>('/importacoes-whatsapp', params),
  obterPorId: (id: string) => getById<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/${id}`),
  reprocessar: (id: string) => post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/${id}/reprocessar`, undefined, AI_TIMEOUT_MS),
  aprovarImportacao: (id: string, payload?: AprovarImportacaoWhatsappPayload) =>
    post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/${id}/confirmar`, payload),
  completarFechamentoFatura: (id: string, payload: AprovarImportacaoWhatsappPayload) =>
    post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/${id}/completar-fechamento-fatura`, payload),
  reabrirImportacao: (id: string) => post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/${id}/reabrir`),
  confirmarItem: (id: string, payload: RevisarItemImportadoPayload) =>
    post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/itens/${id}/confirmar`, payload),
  /**
   * UX-W-23: baixa o documento original com a sessão do usuário (não é link público). O 404 de
   * arquivo removido pela retenção chega como erro com a mensagem do backend.
   */
  baixarDocumento: async (id: string, caminhoArquivo: string | null) => {
    const response = await apiClient.get<Blob>(`/importacoes-whatsapp/${id}/documento`, { responseType: 'blob' });
    const nome =
      nomeDoContentDisposition(response.headers?.['content-disposition']) ??
      caminhoArquivo?.split('/').filter(Boolean).pop() ??
      'documento-original';
    downloadBlob(response.data, nome);
  },
  rejeitarItem: (id: string, payload: RevisarItemImportadoPayload) =>
    post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/itens/${id}/rejeitar`, payload)
};
