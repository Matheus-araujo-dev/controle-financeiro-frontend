import { manualMcpApi } from './manual-mcp-api';
import { apiClient } from './api-client';

vi.mock('./api-client', () => ({
  apiClient: { get: vi.fn() }
}));

describe('manualMcpApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('busca o índice e a página de uma ferramenta', async () => {
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ data: { instrucoes: 'x', visaoGeral: [], grupos: [] } })
      .mockResolvedValueOnce({ data: { ferramenta: 'criar_lancamento' } });

    await expect(manualMcpApi.indice()).resolves.toEqual({ instrucoes: 'x', visaoGeral: [], grupos: [] });
    await expect(manualMcpApi.ferramenta('criar_lancamento')).resolves.toEqual({ ferramenta: 'criar_lancamento' });

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/mcp/manual');
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/mcp/manual/criar_lancamento');
  });
});
