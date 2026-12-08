import { apiKeysApi } from './api-keys-api';
import { apiClient } from './api-client';

vi.mock('./api-client', () => ({
  apiClient: {
    delete: vi.fn(),
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn()
  }
}));

describe('apiKeysApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cria, lista e revoga chaves nos endpoints esperados', async () => {
    const criada = {
      id: 'k1',
      nome: 'Muse',
      keyPrefix: 'cfk_1234',
      key: 'cfk_1234567890abcdef',
      familiaId: 'f1',
      papel: 'Agente',
      expiraEmUtc: '2027-03-08T00:00:00Z',
      criadoEmUtc: '2026-12-08T00:00:00Z'
    };
    const lista = [
      {
        id: 'k1',
        nome: 'Muse',
        keyPrefix: 'cfk_1234',
        familiaId: 'f1',
        papel: 'Agente',
        ativo: true,
        expiraEmUtc: '2027-03-08T00:00:00Z',
        ultimoUsoEmUtc: null,
        criadoEmUtc: '2026-12-08T00:00:00Z'
      }
    ];

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: criada } as never);
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: lista } as never);
    vi.mocked(apiClient.delete).mockResolvedValueOnce(undefined as never);

    await expect(apiKeysApi.criar({ nome: 'Muse' })).resolves.toMatchObject({ key: 'cfk_1234567890abcdef' });
    await expect(apiKeysApi.listar()).resolves.toHaveLength(1);
    await expect(apiKeysApi.revogar('k1')).resolves.toBeUndefined();

    expect(apiClient.post).toHaveBeenCalledWith('/api-keys', { nome: 'Muse' });
    expect(apiClient.get).toHaveBeenCalledWith('/api-keys');
    expect(apiClient.delete).toHaveBeenCalledWith('/api-keys/k1');
  });

  it('envia a expiracao explicita quando informada', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 'k2', key: 'cfk_x' } } as never);

    await apiKeysApi.criar({ nome: 'Temporaria', expiraEmUtc: '2027-01-07T00:00:00.000Z' });

    expect(apiClient.post).toHaveBeenCalledWith('/api-keys', {
      nome: 'Temporaria',
      expiraEmUtc: '2027-01-07T00:00:00.000Z'
    });
  });
});
