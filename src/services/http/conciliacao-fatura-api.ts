import axios from 'axios';
import { getApiFieldErrors } from './api-error';
import type { PreviaReembolsoFaturaRequest, PreviaReembolsoFaturaResponse } from '../../types/generated/api';
import { apiClient } from './api-client';
import type { ConciliacaoFatura, VincularItemFatura, CriarItemFatura, RevisaoFaturaResumo, SugestoesConciliacao } from '../../types/conciliacao-fatura';

/** Limite do PDF de fatura no backend (SEG-20: 20 MB, o mesmo do documento anexado ao agente). */
export const MAX_PDF_FATURA_MB = 20;
export const MAX_PDF_FATURA_BYTES = MAX_PDF_FATURA_MB * 1024 * 1024;
const MENSAGEM_LIMITE_PDF = `O PDF deve ter até ${MAX_PDF_FATURA_MB} MB.`;

export const conciliacaoFaturaApi = {
  previaReembolso: async (faturaId: string, id: string, itemId: string, request: PreviaReembolsoFaturaRequest) =>
    (await apiClient.post<PreviaReembolsoFaturaResponse[]>(`/faturas/${faturaId}/conciliacoes/${id}/itens/${itemId}/previa-reembolso`, request)).data,
  listar: async (faturaId: string) => (await apiClient.get<RevisaoFaturaResumo[]>(`/faturas/${faturaId}/conciliacoes`)).data,
  criar: async (faturaId: string, id: string, itemId: string, request: CriarItemFatura) => {
    await apiClient.post(`/faturas/${faturaId}/conciliacoes/${id}/itens/${itemId}/criar`, request);
  },
  ignorar: async (faturaId: string, id: string, itemId: string) => {
    await apiClient.post(`/faturas/${faturaId}/conciliacoes/${id}/itens/${itemId}/ignorar`);
  },
  salvarRascunho: async (faturaId: string, id: string, itemId: string, dados: unknown, atualizadoEmUtc: string) =>
    (await apiClient.put<{ atualizadoEmUtc: string }>(`/faturas/${faturaId}/conciliacoes/${id}/itens/${itemId}/rascunho`, { dados, atualizadoEmUtc })).data,
  iniciar: async (faturaId: string, arquivo: File, senha?: string) => {
    if (!arquivo.name.toLowerCase().endsWith('.pdf')) throw new Error('Selecione um arquivo PDF.');
    if (arquivo.size === 0) throw new Error('O arquivo PDF está vazio.');
    if (arquivo.size > MAX_PDF_FATURA_BYTES) throw new Error(MENSAGEM_LIMITE_PDF);
    const form = new FormData();
    form.append('arquivo', arquivo);
    if (senha) form.append('senha', senha);
    try {
      return (await apiClient.post<ConciliacaoFatura>(`/faturas/${faturaId}/conciliacoes`, form, { timeout: 240000 })).data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 413) throw new Error(MENSAGEM_LIMITE_PDF, { cause: error });
      const details = Object.values(getApiFieldErrors(error)).flat();
      if (details.length) throw new Error(details.join(' '), { cause: error });
      throw error;
    }
  },
  obter: async (faturaId: string, id: string) =>
    (await apiClient.get<ConciliacaoFatura>(`/faturas/${faturaId}/conciliacoes/${id}`)).data,
  vincular: async (faturaId: string, id: string, itemId: string, request: VincularItemFatura) => {
    await apiClient.post(`/faturas/${faturaId}/conciliacoes/${id}/itens/${itemId}/vincular`, request);
  },
  sugerir: async (faturaId: string, id: string) =>
    (await apiClient.post<SugestoesConciliacao>(`/faturas/${faturaId}/conciliacoes/${id}/sugerir`, null, { timeout: 120000 })).data
};
