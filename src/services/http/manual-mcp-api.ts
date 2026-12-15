import { apiClient } from './api-client';
import type { IndiceManual, ManualFerramenta } from '../../types/manual-mcp';

export const manualMcpApi = {
  indice: async (): Promise<IndiceManual> => {
    const { data } = await apiClient.get<IndiceManual>('/mcp/manual');
    return data;
  },

  /** `visao_geral` devolve as regras comuns; qualquer outro nome, a página da ferramenta. */
  ferramenta: async (nome: string): Promise<ManualFerramenta> => {
    const { data } = await apiClient.get<ManualFerramenta>(`/mcp/manual/${encodeURIComponent(nome)}`);
    return data;
  }
};
