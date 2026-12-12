import { agenteApi, isAbortError, parseSseBlock, type AgenteStreamEvent } from './agente-api';
import { apiClient, authHeadersForFetch, renewSessionForFetch } from './api-client';
import { getApiErrorMessage, isLlmUnavailableError } from './api-error';

vi.mock('./api-client', () => ({
  apiClient: {
    defaults: { baseURL: 'https://api.test/api/v1' },
    delete: vi.fn(),
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn()
  },
  authHeadersForFetch: vi.fn(() => ({ Authorization: 'Bearer t1' })),
  renewSessionForFetch: vi.fn()
}));

function sseResponse(chunks: string[], init: ResponseInit = { status: 200 }) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    }
  });
  return new Response(body, { ...init, headers: { 'Content-Type': 'text/event-stream' } });
}

describe('agenteApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls the expected agent and WhatsApp endpoints', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ data: { insights: [{ tipo: 'INFO', mensagem: 'Resumo' }], tokensUsados: 4 } } as never)
      .mockResolvedValueOnce({
        data: {
          itens: [
            {
              descricao: 'Mercado',
              contaGerencialId: 'cg1',
              contaGerencialDescricao: 'Alimentacao',
              confianca: 0.9
            }
          ]
        }
      } as never);
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ data: { telefone: '+5511999999999', ativo: true, verificadoEm: null } } as never)
      .mockResolvedValueOnce({
        data: {
          receberVencimento: true,
          diasAntecedenciaVencimento: 3,
          receberLimiteCategoria: false,
          receberLimiteResponsavel: true
        }
      } as never);
    vi.mocked(apiClient.put)
      .mockResolvedValueOnce({ data: { telefone: '+5511999999999', ativo: true, verificadoEm: null } } as never)
      .mockResolvedValueOnce({
        data: {
          receberVencimento: true,
          diasAntecedenciaVencimento: 5,
          receberLimiteCategoria: true,
          receberLimiteResponsavel: false
        }
      } as never);
    vi.mocked(apiClient.delete).mockResolvedValue(undefined as never);

    await expect(agenteApi.obterStatusWhatsapp()).resolves.toMatchObject({ ativo: true });
    await expect(agenteApi.registrarWhatsapp({ telefone: '+5511999999999' })).resolves.toMatchObject({ ativo: true });
    await expect(agenteApi.desativarWhatsapp()).resolves.toBeUndefined();
    await expect(agenteApi.obterAlertasWhatsapp()).resolves.toMatchObject({ diasAntecedenciaVencimento: 3 });
    await expect(
      agenteApi.salvarAlertasWhatsapp({
        receberVencimento: true,
        diasAntecedenciaVencimento: 5,
        receberLimiteCategoria: true,
        receberLimiteResponsavel: false
      })
    ).resolves.toMatchObject({ diasAntecedenciaVencimento: 5 });
    await expect(agenteApi.obterInsights('2026-06')).resolves.toMatchObject({ tokensUsados: 4 });
    await expect(agenteApi.categorizar(['Mercado'])).resolves.toMatchObject({ itens: [expect.objectContaining({ descricao: 'Mercado' })] });

    expect(apiClient.get).toHaveBeenCalledWith('/perfil/whatsapp');
    expect(apiClient.put).toHaveBeenCalledWith('/perfil/whatsapp', { telefone: '+5511999999999' });
    expect(apiClient.delete).toHaveBeenCalledWith('/perfil/whatsapp');
    expect(apiClient.get).toHaveBeenCalledWith('/perfil/whatsapp/alertas');
    expect(apiClient.put).toHaveBeenCalledWith('/perfil/whatsapp/alertas', {
      receberVencimento: true,
      diasAntecedenciaVencimento: 5,
      receberLimiteCategoria: true,
      receberLimiteResponsavel: false
    });
    expect(apiClient.post).toHaveBeenCalledWith('/agente/insights', { mesReferencia: '2026-06' }, { timeout: 60_000, _silentError: true });
    expect(apiClient.post).toHaveBeenCalledWith('/agente/categorizar', { descricoes: ['Mercado'] }, { timeout: 30_000 });
    const controller = new AbortController();
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { itens: [] } } as never);
    await agenteApi.categorizar(['Luz'], controller.signal);
    expect(apiClient.post).toHaveBeenLastCalledWith('/agente/categorizar', { descricoes: ['Luz'] }, { timeout: 30_000, signal: controller.signal });
  });

  it('obterInsights retorna fallback quando resposta não tem insights', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: null } as never);
    const result = await agenteApi.obterInsights('2026-06');
    expect(result).toEqual({ insights: [], tokensUsados: 0 });
  });

  it('obterQrWhatsapp retorna status do bridge', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { status: 'qr', qr: 'base64data' } } as never);
    const result = await agenteApi.obterQrWhatsapp();
    expect(result.status).toBe('qr');
    expect(apiClient.get).toHaveBeenCalledWith('/perfil/whatsapp/qr');
  });

  it('obterInsights deixa a falha chegar ao card, sem desligar o tratamento de erro (API-11)', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('401'));
    await expect(agenteApi.obterInsights('2026-06')).rejects.toThrow('401');
    const config = vi.mocked(apiClient.post).mock.calls[0][2]!;
    expect(config).not.toHaveProperty('validateStatus');
  });

  it('lista e abre conversas do histórico do backend (API-09)', async () => {
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ data: [{ id: 'c1', criadaEmUtc: '2026-12-01T10:00:00Z', ultimaMensagemUtc: null, ultimaMensagemResumo: 'Oi', totalMensagens: 2 }] } as never)
      .mockResolvedValueOnce({ data: { id: 'c1', criadaEmUtc: '2026-12-01T10:00:00Z', mensagens: [] } } as never);
    await expect(agenteApi.listarConversas()).resolves.toHaveLength(1);
    await expect(agenteApi.obterConversa('c1')).resolves.toMatchObject({ id: 'c1' });
    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/agente/conversas');
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/agente/conversas/c1');
  });

  describe('perguntarStream (API-09)', () => {
    const fetchMock = vi.fn();
    beforeEach(() => {
      fetchMock.mockReset();
      vi.stubGlobal('fetch', fetchMock);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('consome o SSE com Authorization, repassa o progresso e resolve com o resultado', async () => {
      fetchMock.mockResolvedValueOnce(sseResponse([
        'data: {"tipo":"processando","dados":"Consultando IA..."}\n\n',
        'data: {"tipo":"ferramenta","dados":"consultar_saldo"}\n\ndata: {"tipo":"tex',
        'to","dados":"Seu saldo é R$ 10"}\n\n',
        'data: {"tipo":"concluido"}\n\n',
        'event: resultado\ndata: {"resposta":"Seu saldo é R$ 10","conversaId":"c9","tokensUsados":12}\n\n'
      ]));
      const eventos: AgenteStreamEvent[] = [];

      const resultado = await agenteApi.perguntarStream({ mensagem: 'saldo?', conversaId: 'c8' }, { onEvent: (e) => eventos.push(e) });

      expect(resultado).toEqual({ resposta: 'Seu saldo é R$ 10', conversaId: 'c9', tokensUsados: 12 });
      expect(eventos.map((e) => e.tipo)).toEqual(['processando', 'ferramenta', 'texto', 'concluido']);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.test/api/v1/agente/perguntar-stream');
      expect(init.headers).toMatchObject({ Authorization: 'Bearer t1', 'Content-Type': 'application/json', Accept: 'text/event-stream' });
      expect(JSON.parse(init.body)).toEqual({ mensagem: 'saldo?', conversaId: 'c8' });
    });

    it('envia anexo por multipart no endpoint com arquivo', async () => {
      fetchMock.mockResolvedValueOnce(sseResponse(['event: resultado\ndata: {"resposta":"ok","conversaId":"c1","tokensUsados":1}\n\n']));
      const arquivo = new File(['x'], 'nota.pdf');
      await agenteApi.perguntarStream({ mensagem: 'analise', arquivo });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.test/api/v1/agente/perguntar-stream-com-arquivo');
      expect((init.body as FormData).get('arquivo')).toBe(arquivo);
      expect((init.body as FormData).get('conversaId')).toBeNull();
      expect(init.headers).not.toHaveProperty('Content-Type');
    });

    it('evento de erro do servidor vira exceção com a mensagem dele', async () => {
      fetchMock.mockResolvedValueOnce(sseResponse(['data: {"tipo":"erro","dados":"Não foi possível concluir (ref: X)"}\n\n']));
      await expect(agenteApi.perguntarStream({ mensagem: 'oi' })).rejects.toThrow('Não foi possível concluir (ref: X)');
    });

    it('stream encerrado sem resultado é falha (permite reenviar)', async () => {
      fetchMock.mockResolvedValueOnce(sseResponse(['data: {"tipo":"processando","dados":"..."}\n\n']));
      await expect(agenteApi.perguntarStream({ mensagem: 'oi' })).rejects.toThrow(/interrompida/);
    });

    it('erro HTTP mantém o contrato de erro (503 LLM_UNAVAILABLE)', async () => {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'LLM_UNAVAILABLE', message: 'Troque a chave.' }), { status: 503 }));
      const erro = await agenteApi.perguntarStream({ mensagem: 'oi' }).catch((e: unknown) => e);
      expect(isLlmUnavailableError(erro)).toBe(true);
      expect(getApiErrorMessage(erro)).toBe('Troque a chave.');
    });

    it('renova a sessão no 401 e repete com o token novo', async () => {
      vi.mocked(renewSessionForFetch).mockResolvedValueOnce({ status: 'renewed', token: 't2' });
      fetchMock
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(sseResponse(['event: resultado\ndata: {"resposta":"ok","conversaId":"c1","tokensUsados":1}\n\n']));
      await expect(agenteApi.perguntarStream({ mensagem: 'oi' })).resolves.toMatchObject({ resposta: 'ok' });
      expect(fetchMock.mock.calls[1][1].headers).toMatchObject({ Authorization: 'Bearer t2' });
      expect(authHeadersForFetch).toHaveBeenCalledTimes(1);
    });

    it('401 sem renovação falha sem repetir', async () => {
      vi.mocked(renewSessionForFetch).mockResolvedValueOnce({ status: 'rejected' });
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
      await expect(agenteApi.perguntarStream({ mensagem: 'oi' })).rejects.toBeTruthy();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('repassa o AbortSignal ao fetch e reconhece o cancelamento', async () => {
      const controller = new AbortController();
      fetchMock.mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      }));
      const pending = agenteApi.perguntarStream({ mensagem: 'oi' }, { signal: controller.signal });
      controller.abort();
      const erro = await pending.catch((e: unknown) => e);
      expect(isAbortError(erro)).toBe(true);
    });
  });

  it('parseSseBlock ignora comentários e junta várias linhas de data', () => {
    expect(parseSseBlock(': keep-alive')).toBeNull();
    expect(parseSseBlock('event: resultado\ndata: {"a":\ndata: 1}')).toEqual({ event: 'resultado', data: '{"a":\n1}' });
  });
});
