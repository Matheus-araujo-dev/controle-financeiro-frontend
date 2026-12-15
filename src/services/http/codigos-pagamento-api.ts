import { apiClient } from './api-client';
import type * as Api from '../../types/generated/api';

export type CodigoPagamentoCandidato = Api.CodigoPagamentoCandidatoResponse;
export type ExtrairCodigosResultado = { candidatos: CodigoPagamentoCandidato[]; avisos: string[] };
export type CodigoPagamentoCompetencia = Api.CodigoPagamentoCompetenciaResponse;
export type CodigosPagamentoRecorrencia = { recorrenciaId: string; itens: CodigoPagamentoCompetencia[]; ocorrenciasAtualizadas: number };

export const codigosPagamentoApi = {
  /** Texto do PDF (linhas digitáveis/copia e cola impressos) + textos lidos no navegador (QR Codes). */
  extrair: async (arquivoPdf: File | null, textos: string[]): Promise<ExtrairCodigosResultado> => {
    const form = new FormData();
    if (arquivoPdf) form.append('arquivo', arquivoPdf);
    textos.forEach((texto) => form.append('textos', texto));
    const response = await apiClient.post<Api.ExtrairCodigosPagamentoResponse>('/codigos-pagamento/extrair', form);
    return { candidatos: response.data.candidatos ?? [], avisos: response.data.avisos ?? [] };
  },
  obterDaRecorrencia: async (id: string): Promise<CodigosPagamentoRecorrencia> => {
    const response = await apiClient.get<Api.CodigosPagamentoRecorrenciaResponse>(`/recorrencias/${id}/codigos-pagamento`);
    return normalizar(id, response.data);
  },
  salvarNaRecorrencia: async (id: string, itens: { competencia: string; codigo: string }[]): Promise<CodigosPagamentoRecorrencia> => {
    const response = await apiClient.put<Api.CodigosPagamentoRecorrenciaResponse>(`/recorrencias/${id}/codigos-pagamento`, { itens });
    return normalizar(id, response.data);
  }
};

function normalizar(id: string, data: Api.CodigosPagamentoRecorrenciaResponse): CodigosPagamentoRecorrencia {
  return { recorrenciaId: data.recorrenciaId ?? id, itens: data.itens ?? [], ocorrenciasAtualizadas: data.ocorrenciasAtualizadas ?? 0 };
}
