import { apiClient } from './api-client';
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
  rejeitarItem: (id: string, payload: RevisarItemImportadoPayload) =>
    post<ImportacaoWhatsappDetalhe>(`/importacoes-whatsapp/itens/${id}/rejeitar`, payload)
};
