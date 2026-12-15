import { apiClient } from './api-client';
import type {
  ConfiguracaoNotificacao,
  SalvarConfiguracaoNotificacaoPayload,
  PushSubscriptionRecord,
  RegistrarPushSubscriptionPayload,
  VapidPublicKeyResponse,
  PreferenciasAlerta,
  SalvarPreferenciasAlertaPayload,
  AlertaAtivo,
  RecorrenciaAviso
} from '../../types/alertas';

export const alertasApi = {
  preferencias: {
    obter: async (): Promise<PreferenciasAlerta> => {
      const { data } = await apiClient.get<PreferenciasAlerta>('/alertas/preferencias');
      return data;
    },
    salvar: async (payload: SalvarPreferenciasAlertaPayload): Promise<PreferenciasAlerta> => {
      const { data } = await apiClient.put<PreferenciasAlerta>('/alertas/preferencias', payload);
      return data;
    }
  },
  ativos: {
    listar: async (): Promise<AlertaAtivo[]> => {
      const { data } = await apiClient.get<AlertaAtivo[]>('/alertas/ativos');
      return Array.isArray(data) ? data : [];
    },
    dispensar: async (tipo: string, chave: string): Promise<void> => {
      await apiClient.post('/alertas/ativos/dispensar', { tipo, chave });
    }
  },
  recorrencias: {
    listar: async (): Promise<RecorrenciaAviso[]> => {
      const { data } = await apiClient.get<RecorrenciaAviso[]>('/alertas/recorrencias');
      return Array.isArray(data) ? data : [];
    },
    definirAviso: async (id: string, avisar: boolean): Promise<void> => {
      await apiClient.put(`/alertas/recorrencias/${id}/avisar`, { avisar });
    }
  },
  configuracao: {
    obter: async (): Promise<ConfiguracaoNotificacao> => {
      const { data } = await apiClient.get<ConfiguracaoNotificacao>('/alertas/configuracao');
      return data;
    },
    salvar: async (payload: SalvarConfiguracaoNotificacaoPayload): Promise<ConfiguracaoNotificacao> => {
      const { data } = await apiClient.put<ConfiguracaoNotificacao>('/alertas/configuracao', payload);
      return data;
    }
  },
  push: {
    obterVapidKey: async (): Promise<VapidPublicKeyResponse> => {
      const { data } = await apiClient.get<VapidPublicKeyResponse>('/alertas/push/vapid-key');
      return data;
    },
    listarSubscriptions: async (): Promise<PushSubscriptionRecord[]> => {
      const { data } = await apiClient.get<PushSubscriptionRecord[]>('/alertas/push/subscriptions');
      return data;
    },
    registrarSubscription: async (payload: RegistrarPushSubscriptionPayload): Promise<PushSubscriptionRecord> => {
      const { data } = await apiClient.post<PushSubscriptionRecord>('/alertas/push/subscriptions', payload);
      return data;
    },
    removerSubscription: async (id: string): Promise<void> => {
      await apiClient.delete(`/alertas/push/subscriptions/${id}`);
    },
    /**
     * Remove a inscrição deste navegador pelo endpoint (idempotente: 204 exista ou não). É chamado no
     * logout, com a identidade capturada antes de a sessão local ser apagada — por isso não usa o
     * `apiClient`: os interceptors leriam a sessão já vazia e, num 401, tentariam renová-la,
     * devolvendo a sessão a quem acabou de sair.
     */
    removerDispositivo: async (endpoint: string, identidade: Record<string, string>, timeoutMs = 4000): Promise<void> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(`${apiClient.defaults?.baseURL ?? '/api/v1'}/alertas/push/subscriptions/remover-dispositivo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...identidade },
          body: JSON.stringify({ endpoint }),
          // O pedido termina mesmo que a aba feche logo depois de "Sair".
          keepalive: true,
          signal: controller.signal
        });
        if (!response.ok) throw new Error(`Falha ao remover o dispositivo (${response.status}).`);
      } finally {
        clearTimeout(timer);
      }
    }
  }
};
