import { alertasApi } from './alertas-api';
import { apiClient } from './api-client';
import type { ConfiguracaoNotificacao } from '../../types/alertas';

vi.mock('./api-client', () => ({
  apiClient: {
    get: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
    delete: vi.fn()
  }
}));

const mockConfig: ConfiguracaoNotificacao = {
  emailAtivo: false,
  emailDestinatario: null,
  emailVencimento: true,
  emailDiasAntecedencia: 3,
  emailLimiteCategoria: false,
  pushAtivo: false,
  pushVencimento: true,
  pushDiasAntecedencia: 1,
  pushLimiteCategoria: false
};

describe('alertasApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('preferencias: GET e PUT /alertas/preferencias', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { tipos: [] } });
    await alertasApi.preferencias.obter();
    expect(apiClient.get).toHaveBeenCalledWith('/alertas/preferencias');
    vi.mocked(apiClient.put).mockResolvedValue({ data: { tipos: [] } });
    const payload = { emailDestinatario: null, horariosEnvio: ['07:00'], fusoHorario: null, tipos: [] };
    await alertasApi.preferencias.salvar(payload);
    expect(apiClient.put).toHaveBeenCalledWith('/alertas/preferencias', payload);
  });

  it('ativos: lista (só array) e dispensa', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [{ chave: 'a' }] }).mockResolvedValueOnce({ data: { items: [] } });
    expect(await alertasApi.ativos.listar()).toHaveLength(1);
    expect(await alertasApi.ativos.listar()).toEqual([]);
    vi.mocked(apiClient.post).mockResolvedValue({});
    await alertasApi.ativos.dispensar('T', 'c');
    expect(apiClient.post).toHaveBeenCalledWith('/alertas/ativos/dispensar', { tipo: 'T', chave: 'c' });
  });

  it('recorrencias: lista e define aviso', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: null });
    expect(await alertasApi.recorrencias.listar()).toEqual([]);
    vi.mocked(apiClient.put).mockResolvedValue({});
    await alertasApi.recorrencias.definirAviso('r1', true);
    expect(apiClient.put).toHaveBeenCalledWith('/alertas/recorrencias/r1/avisar', { avisar: true });
  });

  it('configuracao.obter faz GET /alertas/configuracao', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: mockConfig });
    const result = await alertasApi.configuracao.obter();
    expect(apiClient.get).toHaveBeenCalledWith('/alertas/configuracao');
    expect(result).toEqual(mockConfig);
  });

  it('configuracao.salvar faz PUT /alertas/configuracao', async () => {
    vi.mocked(apiClient.put).mockResolvedValue({ data: mockConfig });
    const result = await alertasApi.configuracao.salvar(mockConfig);
    expect(apiClient.put).toHaveBeenCalledWith('/alertas/configuracao', mockConfig);
    expect(result).toEqual(mockConfig);
  });

  it('push.obterVapidKey faz GET /alertas/push/vapid-key', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { publicKey: 'pk123' } });
    const result = await alertasApi.push.obterVapidKey();
    expect(apiClient.get).toHaveBeenCalledWith('/alertas/push/vapid-key');
    expect(result.publicKey).toBe('pk123');
  });

  it('push.listarSubscriptions faz GET /alertas/push/subscriptions', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: [] });
    await alertasApi.push.listarSubscriptions();
    expect(apiClient.get).toHaveBeenCalledWith('/alertas/push/subscriptions');
  });

  it('push.registrarSubscription faz POST /alertas/push/subscriptions', async () => {
    const payload = { endpoint: 'https://fcm.googleapis.com/test', p256dh: 'key', auth: 'auth' };
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: '1', endpoint: payload.endpoint, ativo: true } });
    await alertasApi.push.registrarSubscription(payload);
    expect(apiClient.post).toHaveBeenCalledWith('/alertas/push/subscriptions', payload);
  });

  it('push.removerSubscription faz DELETE /alertas/push/subscriptions/{id}', async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: undefined });
    await alertasApi.push.removerSubscription('sub-1');
    expect(apiClient.delete).toHaveBeenCalledWith('/alertas/push/subscriptions/sub-1');
  });

  describe('push.removerDispositivo', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('faz POST com o endpoint e a identidade recebida, sem passar pelos interceptors', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
      vi.stubGlobal('fetch', fetchMock);

      await alertasApi.push.removerDispositivo('https://push.example/abc', { Authorization: 'Bearer t' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toMatch(/\/alertas\/push\/subscriptions\/remover-dispositivo$/);
      expect(init).toMatchObject({ method: 'POST', keepalive: true, body: JSON.stringify({ endpoint: 'https://push.example/abc' }) });
      expect(init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer t' });
      expect(apiClient.post).not.toHaveBeenCalled();
    });

    it('resposta de erro vira exceção (quem chama decide ignorar)', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
      await expect(alertasApi.push.removerDispositivo('e', {})).rejects.toThrow('401');
    });
  });
});
