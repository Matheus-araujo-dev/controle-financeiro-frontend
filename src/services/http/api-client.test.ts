import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { registerApiClientInterceptors, REQUEST_TIMEOUTS, resolveApiBaseUrl, resolveRequestTimeout } from './api-client';
import { HTML_RESPONSE_MESSAGE } from './api-error';
import { useAuthStore } from '../../store/auth-store';
import { useNotificationStore } from '../../store/notification-store';
import { resetSessionRefreshForTests } from './session-refresh';

// A recusa de renovação fica memorizada no módulo; cada teste começa sem ela.
beforeEach(() => resetSessionRefreshForTests());

function createAxiosClient(status?: number) {
  return axios.create({
    adapter: async (config) => {
      throw new AxiosError(
        status === 401 ? 'Unauthorized' : 'Server Error',
        'ERR_TEST',
        config as InternalAxiosRequestConfig,
        undefined,
        status
          ? {
              data: {
                code: status === 401 ? 'UNAUTHORIZED' : 'UNEXPECTED_ERROR',
                message: status === 401 ? 'Nao autorizado.' : 'Falha na API.',
                errors: {},
                traceId: 'trace-id'
              },
              status,
              statusText: 'Error',
              headers: {},
              config: config as InternalAxiosRequestConfig
            }
          : undefined
      );
    }
  });
}

function createHeaderEchoClient() {
  return axios.create({
    adapter: async (config) => ({
      data: {
        debugUserHeader:
          typeof config.headers?.get === 'function' ? config.headers.get('X-Debug-User') : config.headers?.['X-Debug-User']
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: config as InternalAxiosRequestConfig
    })
  });
}

// O servidor recusa a renovação (refresh token ausente/expirado).
function mockRefreshRefused() {
  return vi.spyOn(axios, 'post').mockRejectedValue(
    new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, { status: 401, statusText: 'Unauthorized', headers: {}, config: {} as InternalAxiosRequestConfig, data: {} })
  );
}

describe('registerApiClientInterceptors', () => {
  beforeEach(() => {
    useAuthStore.setState({
      mode: 'development',
      currentUser: {
        userId: 'codex',
        displayName: 'Codex'
      }
    });
    useNotificationStore.getState().clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('sends the development user header when a session exists', async () => {
    const client = createHeaderEchoClient();
    registerApiClientInterceptors(client);

    const response = await client.get('/seguro');

    expect(response.data.debugUserHeader).toBe('codex');
  });

  it('clears the session on unauthorized responses', async () => {
    const refresh = mockRefreshRefused();
    const client = createAxiosClient(401);
    registerApiClientInterceptors(client);

    await expect(client.get('/seguro')).rejects.toBeInstanceOf(AxiosError);

    expect(useAuthStore.getState().currentUser).toBeNull();
    expect(useNotificationStore.getState().queue).toHaveLength(1);
    refresh.mockRestore();
  });

  it('pushes an error notification for server failures', async () => {
    const client = createAxiosClient(500);
    registerApiClientInterceptors(client);

    await expect(client.get('/falha')).rejects.toBeInstanceOf(AxiosError);

    expect(useNotificationStore.getState().queue[0]).toMatchObject({
      level: 'error',
      title: 'Falha na comunicação com a API'
    });
  });
});

describe('resolveApiBaseUrl', () => {
  it('uses the configured environment URL when provided', () => {
    expect(resolveApiBaseUrl('http://localhost:5000/api/v1')).toBe('http://localhost:5000/api/v1');
  });

  it('falls back to port 5000 when the frontend runs on a local Vite port', () => {
    expect(resolveApiBaseUrl(undefined, { hostname: '127.0.0.1', protocol: 'http:', port: '5173' })).toBe(
      'http://127.0.0.1:5000/api/v1'
    );
  });

  it('falls back to port 5000 for localhost:5172', () => {
    expect(resolveApiBaseUrl(undefined, { hostname: 'localhost', protocol: 'http:', port: '5172' })).toBe(
      'http://localhost:5000/api/v1'
    );
  });

  it('keeps the current origin when not running on a local Vite port', () => {
    expect(resolveApiBaseUrl(undefined, { hostname: 'app.example.com', protocol: 'https:', port: '443' })).toBe(
      'https://app.example.com/api/v1'
    );
  });

  it('ignores blank environment URL and falls back to location', () => {
    expect(resolveApiBaseUrl('   ', { hostname: 'app.example.com', protocol: 'https:', port: '443' })).toBe(
      'https://app.example.com/api/v1'
    );
  });

  it('includes non-standard port in URL', () => {
    expect(resolveApiBaseUrl(undefined, { hostname: 'app.example.com', protocol: 'https:', port: '8443' })).toBe(
      'https://app.example.com:8443/api/v1'
    );
  });

  it('uses http default port 80 without port segment', () => {
    expect(resolveApiBaseUrl(undefined, { hostname: 'app.example.com', protocol: 'http:', port: '80' })).toBe(
      'http://app.example.com/api/v1'
    );
  });

  it('falls back to 127.0.0.1 when hostname is empty', () => {
    const result = resolveApiBaseUrl(undefined, { hostname: '', protocol: 'http:', port: '5173' });
    expect(result).toBe('http://127.0.0.1:5000/api/v1');
  });
});

describe('registerApiClientInterceptors — JWT token path', () => {
  beforeEach(() => {
    useNotificationStore.getState().clear();
  });

  it('sends Authorization Bearer header when token is set', async () => {
    useAuthStore.setState({ mode: 'jwt', token: 'test-jwt-token', currentUser: { userId: 'u1', displayName: 'User' } });

    let capturedAuth: string | undefined;
    const client = axios.create({
      adapter: async (config) => {
        capturedAuth =
          typeof config.headers?.get === 'function'
            ? (config.headers.get('Authorization') as string)
            : (config.headers?.['Authorization'] as string);
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config: config as InternalAxiosRequestConfig };
      }
    });
    registerApiClientInterceptors(client);

    await client.get('/seguro');
    expect(capturedAuth).toBe('Bearer test-jwt-token');
    useAuthStore.setState({ token: null });
  });

  it('does not push error notification for 401 responses', async () => {
    useAuthStore.setState({ mode: 'jwt', token: 'expired', currentUser: { userId: 'u1', displayName: 'User' } });
    const refresh = mockRefreshRefused();
    const client = createAxiosClient(401);
    registerApiClientInterceptors(client);

    await expect(client.get('/seguro')).rejects.toBeInstanceOf(AxiosError);

    const notifications = useNotificationStore.getState().queue;
    expect(notifications.every((n) => n.level !== 'error')).toBe(true);
    useAuthStore.setState({ token: null });
    refresh.mockRestore();
  });
});

it('does not restore a session when a pending refresh finishes after logout', async () => {
  useAuthStore.getState().signIn({ userId: 'old', displayName: 'Old' });
  let finish!: (value: unknown) => void;
  const post = vi.spyOn(axios, 'post').mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const client = createAxiosClient(401);
  registerApiClientInterceptors(client);
  const request = client.get('/seguro').catch((error: unknown) => error);
  await vi.waitFor(() => expect(post).toHaveBeenCalled());
  useAuthStore.getState().clearSession();
  useAuthStore.getState().signIn({ userId: 'new', displayName: 'New' });
  finish({ data: { accessToken: 'old-token', usuario: { id: 'old', nome: 'Old' } } });
  await request;
  expect(useAuthStore.getState().currentUser?.userId).toBe('new');
  post.mockRestore();
});

it('renews once for concurrent unauthorized requests and retries with the new token', async () => {
  useAuthStore.getState().signIn({ userId: 'renew', displayName: 'Renew' });
  useAuthStore.setState({ token: 'expired' });
  const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { accessToken: 'fresh', usuario: { id: 'renew', nome: 'Renew' } } });
  const client = axios.create({ adapter: async (config) => {
    if (config.headers.Authorization !== 'Bearer fresh') throw new AxiosError('Unauthorized', 'ERR_TEST', config, undefined, { status: 401, statusText: 'Unauthorized', headers: {}, config, data: {} });
    return { status: 200, statusText: 'OK', headers: {}, config, data: 'private' };
  } });
  registerApiClientInterceptors(client);
  const responses = await Promise.all([client.get('/one'), client.get('/two')]);
  expect(responses.map((response) => response.data)).toEqual(['private', 'private']);
  expect(post).toHaveBeenCalledOnce();
  post.mockRestore();
});

it('discards a successful response issued before changing workspaces', async () => {
  useAuthStore.getState().signIn({ userId: 'user', displayName: 'User' });
  let finish!: () => void;
  const client = axios.create({ adapter: (config) => new Promise((resolve) => { finish = () => resolve({ status: 200, statusText: 'OK', headers: {}, config, data: 'old-private-data' }); }) });
  registerApiClientInterceptors(client);
  const request = client.get('/saldo').catch((error: unknown) => error);
  await vi.waitFor(() => expect(finish).toBeDefined());
  useAuthStore.getState().signIn({ userId: 'user', displayName: 'User', workspace: { id: 'new', nome: 'New', papel: 'Membro' } });
  finish();
  expect(axios.isCancel(await request)).toBe(true);
});

it('cancels a retry if the session changes before its request interceptors execute', async () => {
  useAuthStore.getState().signIn({ userId: 'original', displayName: 'Original' });
  useAuthStore.setState({ token: 'expired' });
  const refresh = vi.spyOn(axios, 'post').mockResolvedValue({ data: { accessToken: 'renewed', usuario: { id: 'original', nome: 'Original' } } });
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    if (config.headers.Authorization === 'Bearer expired') throw new AxiosError('Unauthorized', 'ERR_TEST', config, undefined, { status: 401, statusText: 'Unauthorized', headers: {}, config, data: {} });
    return { status: 200, statusText: 'OK', headers: {}, config, data: 'mutation-applied' };
  });
  const client = axios.create({ adapter });
  registerApiClientInterceptors(client);
  // Axios runs request interceptors asynchronously, in reverse registration order.
  client.interceptors.request.use((config) => {
    if ((config as InternalAxiosRequestConfig & { _retried?: boolean })._retried) {
      useAuthStore.getState().signIn({ userId: 'other', displayName: 'Other' });
      useAuthStore.setState({ token: 'other-token' });
    }
    return config;
  });
  try {
    const result = await client.post('/contas-pagar', { valor: 10 }).catch((error: unknown) => error);
    expect(axios.isCancel(result)).toBe(true);
    expect(adapter).toHaveBeenCalledOnce();
    expect(useAuthStore.getState().currentUser?.userId).toBe('other');
  } finally {
    refresh.mockRestore();
  }
});

describe('renovação de sessão que falha', () => {
  function expiredSession() {
    useAuthStore.setState({ mode: 'google' });
    useAuthStore.getState().signIn({ userId: 'user', displayName: 'User' });
    useAuthStore.setState({ token: 'expired' });
    useNotificationStore.getState().clear();
  }

  afterEach(() => {
    useAuthStore.getState().clearSession();
    useAuthStore.setState({ mode: 'development' });
    useNotificationStore.getState().clear();
  });

  it('mantém a sessão quando o refresh falha por erro de rede', async () => {
    expiredSession();
    const post = vi.spyOn(axios, 'post').mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));
    const client = createAxiosClient(401);
    registerApiClientInterceptors(client);

    await expect(client.get('/seguro')).rejects.toBeInstanceOf(AxiosError);

    expect(useAuthStore.getState().currentUser?.userId).toBe('user');
    expect(useAuthStore.getState().token).toBe('expired');
    const queue = useNotificationStore.getState().queue;
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ level: 'error', title: 'Falha na comunicação com a API' });
    post.mockRestore();
  });

  it('mantém a sessão quando o refresh responde 5xx', async () => {
    expiredSession();
    const post = vi.spyOn(axios, 'post').mockRejectedValue(
      new AxiosError('Bad Gateway', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 502, statusText: 'Bad Gateway', headers: {}, config: {} as InternalAxiosRequestConfig, data: {} })
    );
    const client = createAxiosClient(401);
    registerApiClientInterceptors(client);

    await expect(client.get('/seguro')).rejects.toBeInstanceOf(AxiosError);

    expect(useAuthStore.getState().currentUser?.userId).toBe('user');
    post.mockRestore();
  });

  it.each([401, 403])('encerra a sessão quando o refresh é recusado com %i', async (status) => {
    expiredSession();
    const post = vi.spyOn(axios, 'post').mockRejectedValue(
      new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, statusText: 'Refused', headers: {}, config: {} as InternalAxiosRequestConfig, data: {} })
    );
    const client = createAxiosClient(401);
    registerApiClientInterceptors(client);

    await expect(client.get('/seguro')).rejects.toBeInstanceOf(AxiosError);

    expect(useAuthStore.getState().currentUser).toBeNull();
    expect(useNotificationStore.getState().queue[0]).toMatchObject({ level: 'warning', title: 'Sessão expirada' });
    post.mockRestore();
  });
});

describe('tempo limite por tipo de requisição (API-07)', () => {
  it('usa 10 s em consultas, 30 s em mutações e 120 s em envio de arquivo', () => {
    expect(resolveRequestTimeout({ method: 'get' })).toBe(REQUEST_TIMEOUTS.query);
    expect(resolveRequestTimeout({ method: 'post', data: { valor: 1 } })).toBe(REQUEST_TIMEOUTS.mutation);
    expect(resolveRequestTimeout({ method: 'delete' })).toBe(REQUEST_TIMEOUTS.mutation);
    expect(resolveRequestTimeout({ method: 'post', data: new FormData() })).toBe(REQUEST_TIMEOUTS.upload);
    expect(REQUEST_TIMEOUTS.mutation).toBeGreaterThanOrEqual(30_000);
    expect(REQUEST_TIMEOUTS.upload).toBeGreaterThanOrEqual(60_000);
  });

  it('respeita o timeout explícito da chamada', () => {
    expect(resolveRequestTimeout({ method: 'post', timeout: 240_000 })).toBe(240_000);
  });

  it('aplica o timeout no interceptor de requisição', async () => {
    let timeout: number | undefined;
    const client = axios.create({
      adapter: async (config) => {
        timeout = config.timeout;
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config: config as InternalAxiosRequestConfig };
      }
    });
    registerApiClientInterceptors(client);
    await client.post('/contas-pagar', { valor: 10 });
    expect(timeout).toBe(REQUEST_TIMEOUTS.mutation);
  });
});

describe('mensagens de erro da API (API-06)', () => {
  function clientRejecting(status: number, data: unknown) {
    return axios.create({
      adapter: async (config) => {
        throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config as InternalAxiosRequestConfig, undefined, {
          data, status, statusText: '', headers: {}, config: config as InternalAxiosRequestConfig
        });
      }
    });
  }

  beforeEach(() => useNotificationStore.getState().clear());

  it('troca a mensagem técnica do Axios pela mensagem do backend', async () => {
    const client = clientRejecting(422, { code: 'BUSINESS_RULE', message: 'Saldo insuficiente no plano.', errors: {}, traceId: 't' });
    registerApiClientInterceptors(client);
    const error = (await client.post('/planos/1/retiradas', {}).catch((e: unknown) => e)) as AxiosError;
    expect(error).toBeInstanceOf(AxiosError);
    expect(error.message).toBe('Saldo insuficiente no plano.');
  });

  it('inclui as mensagens por campo de VALIDATION_ERROR', async () => {
    const client = clientRejecting(400, {
      code: 'VALIDATION_ERROR',
      message: 'Um ou mais campos são inválidos.',
      errors: { Valor: ['Valor deve ser maior que zero.'] },
      traceId: 't'
    });
    registerApiClientInterceptors(client);
    const error = (await client.post('/x', {}).catch((e: unknown) => e)) as AxiosError;
    expect(error.message).toBe('Um ou mais campos são inválidos. Valor deve ser maior que zero.');
  });

  it('lê o corpo JSON de erros de download (responseType blob)', async () => {
    const body = new Blob([JSON.stringify({ code: 'NOT_FOUND', message: 'Arquivo não encontrado.', errors: {} })], { type: 'application/json' });
    const client = clientRejecting(404, body);
    registerApiClientInterceptors(client);
    const error = (await client.get('/arquivo', { responseType: 'blob' }).catch((e: unknown) => e)) as AxiosError;
    expect(error.message).toBe('Arquivo não encontrado.');
  });

  it('avisa que o serviço de IA está indisponível com a orientação do backend (503)', async () => {
    const client = clientRejecting(503, { code: 'LLM_UNAVAILABLE', message: 'Provedor sem saldo: configure outra chave.', errors: {} });
    registerApiClientInterceptors(client);
    await client.post('/agente/perguntar', {}).catch(() => undefined);
    expect(useNotificationStore.getState().queue[0]).toMatchObject({
      level: 'error',
      title: 'Serviço de IA indisponível',
      description: 'Provedor sem saldo: configure outra chave.'
    });
  });

  it('recusa resposta HTML (rewrite do host estático) em vez de tratá-la como dados', async () => {
    const client = axios.create({
      adapter: async (config) => ({
        data: '<!doctype html><html></html>',
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'text/html; charset=utf-8' },
        config: config as InternalAxiosRequestConfig
      })
    });
    registerApiClientInterceptors(client);
    const error = (await client.get('/contas-pagar').catch((e: unknown) => e)) as AxiosError;
    expect(error).toBeInstanceOf(AxiosError);
    expect(error.message).toBe(HTML_RESPONSE_MESSAGE);
  });
});

it('401 de requisição emitida antes da troca de espaço não renova nem encerra a sessão nova', async () => {
  // O backend passou a invalidar o access token antigo assim que o espaço muda: as respostas 401
  // das requisições que ainda estavam em voo não podem derrubar a sessão recém-trocada.
  useAuthStore.getState().signIn({ userId: 'user', displayName: 'User', workspace: { id: 'antigo', nome: 'Antigo', papel: 'Membro' } });
  useAuthStore.setState({ token: 'token-antigo' });
  const refresh = vi.spyOn(axios, 'post');
  let rejeitar!: () => void;
  const tokens: string[] = [];
  const client = axios.create({
    adapter: (config) => {
      tokens.push(String(config.headers.Authorization));
      if (config.headers.Authorization === 'Bearer token-novo') return Promise.resolve({ status: 200, statusText: 'OK', headers: {}, config, data: 'dados-do-espaco-novo' });
      return new Promise((_resolve, reject) => {
        rejeitar = () => reject(new AxiosError('Unauthorized', 'ERR_TEST', config, undefined, { status: 401, statusText: 'Unauthorized', headers: {}, config, data: {} }));
      });
    }
  });
  registerApiClientInterceptors(client);
  const emVoo = client.get('/saldo').catch((error: unknown) => error);
  await vi.waitFor(() => expect(rejeitar).toBeDefined());

  useAuthStore.getState().applyTokenResponse({
    accessToken: 'token-novo',
    usuario: { id: 'user', nome: 'User', workspace: { id: 'novo', nome: 'Novo', papel: 'Membro' } }
  } as never);
  rejeitar();

  expect(axios.isCancel(await emVoo)).toBe(true);
  expect(refresh).not.toHaveBeenCalled();
  expect(useAuthStore.getState().token).toBe('token-novo');
  expect(useAuthStore.getState().currentUser?.workspace?.id).toBe('novo');
  // Toda requisição seguinte já sai com o token novo.
  await expect(client.get('/saldo')).resolves.toEqual(expect.objectContaining({ data: 'dados-do-espaco-novo' }));
  expect(tokens.at(-1)).toBe('Bearer token-novo');
  refresh.mockRestore();
});
