import { apiClient } from './api-client';
import type { ConfiguracaoLlm, SalvarConfiguracaoLlmPayload } from '../../types/llm';

export const llmApi = {
  obterConfiguracao: async (): Promise<ConfiguracaoLlm> => {
    const { data } = await apiClient.get<ConfiguracaoLlm>('/llm/configuracao');
    return data;
  },

  salvarConfiguracao: async (payload: SalvarConfiguracaoLlmPayload): Promise<ConfiguracaoLlm> => {
    const { data } = await apiClient.put<ConfiguracaoLlm>('/llm/configuracao', payload);
    return data;
  },

  removerConfiguracao: async (): Promise<void> => {
    await apiClient.delete('/llm/configuracao');
  }
};
