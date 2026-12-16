import { apiClient } from './api-client';
import type {
  AuditoriaEntrada,
  AuditoriaFiltros,
  AuditoriaLista,
  AuditoriaOpcoes,
  TipoEntidadeAuditoria
} from '../../types/auditoria';

function semVazios(filtros: AuditoriaFiltros): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(filtros).filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
  ) as Record<string, string | number>;
}

export const auditoriaApi = {
  /** Histórico de uma entidade, mais recente primeiro. */
  historico: async (tipo: TipoEntidadeAuditoria, id: string): Promise<AuditoriaEntrada[]> => {
    const { data } = await apiClient.get<AuditoriaEntrada[]>(`/auditoria/${tipo}/${id}`);
    return data;
  },

  /** Histórico de uma entidade paginado (mais recente primeiro), com o total de eventos. */
  historicoPaginado: async (
    tipo: TipoEntidadeAuditoria,
    id: string,
    page: number,
    pageSize = 10
  ): Promise<AuditoriaLista> => {
    const { data } = await apiClient.get<AuditoriaLista>(`/auditoria/${tipo}/${id}/paginado`, { params: { page, pageSize } });
    return data;
  },

  /** Consulta geral (só administrador), paginada. */
  listar: async (filtros: AuditoriaFiltros): Promise<AuditoriaLista> => {
    const { data } = await apiClient.get<AuditoriaLista>('/auditoria', { params: semVazios(filtros) });
    return data;
  },

  opcoes: async (): Promise<AuditoriaOpcoes> => {
    const { data } = await apiClient.get<AuditoriaOpcoes>('/auditoria/opcoes');
    return data;
  }
};
