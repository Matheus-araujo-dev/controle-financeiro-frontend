import { auditoriaApi } from './auditoria-api';
import { apiClient } from './api-client';

vi.mock('./api-client', () => ({ apiClient: { get: vi.fn() } }));

describe('auditoriaApi', () => {
  beforeEach(() => vi.mocked(apiClient.get).mockResolvedValue({ data: [] } as never));

  it('chama as rotas de histórico, consulta e opções', async () => {
    await auditoriaApi.historico('pessoas', 'p1');
    expect(apiClient.get).toHaveBeenCalledWith('/auditoria/pessoas/p1');

    await auditoriaApi.listar({ tipo: '', origem: 'Mcp', page: 2, pageSize: 25, de: undefined });
    expect(apiClient.get).toHaveBeenCalledWith('/auditoria', { params: { origem: 'Mcp', page: 2, pageSize: 25 } });

    await auditoriaApi.opcoes();
    expect(apiClient.get).toHaveBeenCalledWith('/auditoria/opcoes');
  });
});
