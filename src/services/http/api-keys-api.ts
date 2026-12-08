import { apiClient } from './api-client';
import type { ApiKey, ApiKeyCriada, CriarApiKeyPayload } from '../../types/api-keys';

export const apiKeysApi = {
  criar: async (payload: CriarApiKeyPayload): Promise<ApiKeyCriada> => {
    const { data } = await apiClient.post<ApiKeyCriada>('/api-keys', payload);
    return data;
  },

  listar: async (): Promise<ApiKey[]> => {
    const { data } = await apiClient.get<ApiKey[]>('/api-keys');
    return data;
  },

  revogar: async (id: string): Promise<void> => {
    await apiClient.delete(`/api-keys/${id}`);
  }
};
