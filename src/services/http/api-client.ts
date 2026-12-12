import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { getApiErrorCode, getApiErrorMessage, HTML_RESPONSE_MESSAGE, isSessionRefreshRejected } from './api-error';
import { refreshSessionOnce } from './session-refresh';
import { notify } from '../../store/notification-store';
import { getSessionRevision, useAuthStore } from '../../store/auth-store';
import type { AuthTokenResponse } from '../../types/auth';

type BrowserLocationLike = Pick<Location, 'hostname' | 'protocol' | 'port'>;
const developmentUserHeader = (import.meta.env.VITE_DEVELOPMENT_USER_HEADER as string | undefined) ?? 'X-Debug-User';
const localDevHosts = new Set(['localhost', '127.0.0.1']);
const localDevPorts = new Set(['5172', '5173']);
const defaultApiPort = '5000';

export function resolveApiBaseUrl(envBaseUrl?: string, browserLocation: BrowserLocationLike = window.location) {
  if (envBaseUrl && envBaseUrl.trim().length > 0) {
    return envBaseUrl;
  }

  const hostname = browserLocation.hostname || '127.0.0.1';
  const protocol = browserLocation.protocol || 'http:';
  const port = browserLocation.port || (protocol === 'https:' ? '443' : '80');

  if (localDevHosts.has(hostname) && localDevPorts.has(port)) {
    return `${protocol}//${hostname}:${defaultApiPort}/api/v1`;
  }

  const isDefaultPort = (protocol === 'http:' && port === '80') || (protocol === 'https:' && port === '443');
  const portSegment = isDefaultPort ? '' : `:${port}`;
  return `${protocol}//${hostname}${portSegment}/api/v1`;
}

declare module 'axios' {
  interface AxiosRequestConfig {
    /**
     * API-11: a chamada trata a própria falha (ex.: card que mostra "indisponível"): o interceptor
     * continua renovando a sessão no 401, mas não exibe o toast global de erro.
     */
    _silentError?: boolean;
  }
}

type RetriableRequestConfig = InternalAxiosRequestConfig & { _retried?: boolean; _sessionRevision?: number };

/** Tempo limite padrão por tipo de requisição (API-07); um `timeout` explícito na chamada prevalece. */
export const REQUEST_TIMEOUTS = {
  /** Consultas idempotentes. */
  query: 10_000,
  /** Mutações (POST/PUT/PATCH/DELETE): cold start do servidor não pode virar "falha" com a operação concluída. */
  mutation: 30_000,
  /** Envio de arquivo (multipart/form-data): fotos de até 10 MB em rede móvel. */
  upload: 120_000
} as const;

const SAFE_METHODS = new Set(['get', 'head', 'options']);

export function resolveRequestTimeout(config: Pick<InternalAxiosRequestConfig, 'method' | 'data' | 'timeout'>): number {
  if (config.timeout && config.timeout > 0) return config.timeout;
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) return REQUEST_TIMEOUTS.upload;
  return SAFE_METHODS.has((config.method ?? 'get').toLowerCase()) ? REQUEST_TIMEOUTS.query : REQUEST_TIMEOUTS.mutation;
}

// Renovação que não chegou a ser respondida (rede, timeout, 5xx): a sessão continua valendo.
const REFRESH_UNAVAILABLE = 'unavailable';
type RefreshResult = AuthTokenResponse | typeof REFRESH_UNAVAILABLE | null;

async function tryRefreshSession(baseURL: string): Promise<RefreshResult> {
  const revision = getSessionRevision();
  // Refresh token is sent automatically via HttpOnly cookie — no body needed.
  // Ponto único de renovação (mesma aba e entre abas): ver session-refresh.ts.
  try {
    const tokens = await refreshSessionOnce(() =>
      axios
        .post<AuthTokenResponse>(`${baseURL}/auth/refresh`, {}, { timeout: REQUEST_TIMEOUTS.query, withCredentials: true })
        .then((response) => response.data)
    );
    if (revision !== getSessionRevision()) return null;
    useAuthStore.getState().applyTokenResponse(tokens);
    return tokens;
  } catch (error) {
    return isSessionRefreshRejected(error) ? null : REFRESH_UNAVAILABLE;
  }
}

/**
 * Renovação para quem não passa pelo Axios (streaming com `fetch`, API-09): mesma regra do interceptor.
 * `renewed` traz o token novo; `rejected` já encerrou a sessão; `unavailable` mantém a sessão.
 */
export async function renewSessionForFetch(): Promise<{ status: 'renewed'; token: string } | { status: 'rejected' | 'unavailable' }> {
  const result = await tryRefreshSession(apiClient.defaults.baseURL ?? '');
  if (result === REFRESH_UNAVAILABLE) return { status: 'unavailable' };
  if (result) return { status: 'renewed', token: result.accessToken };
  const { mode, clearSession } = useAuthStore.getState();
  clearSession();
  if (mode !== 'disabled') notify('warning', 'Sessão expirada', 'Faça login novamente.');
  return { status: 'rejected' };
}

/** Cabeçalhos de identidade que o interceptor aplicaria (token, ou usuário simulado no modo local). */
export function authHeadersForFetch(): Record<string, string> {
  const { mode, currentUser, token } = useAuthStore.getState();
  if (token) return { Authorization: `Bearer ${token}` };
  if (mode === 'development' && currentUser?.userId) return { [developmentUserHeader]: currentUser.userId };
  return {};
}

function isHtmlResponse(response: AxiosResponse) {
  const responseType = response.config?.responseType;
  if (responseType === 'blob' || responseType === 'arraybuffer' || responseType === 'text') return false;
  const contentType = String(response.headers?.['content-type'] ?? '');
  return contentType.includes('text/html') || (typeof response.data === 'string' && /^\s*<!doctype html/i.test(response.data));
}

/** Corpo de erro em Blob (downloads com `responseType: 'blob'`) volta a ser o JSON do backend. */
async function readBlobErrorBody(error: AxiosError) {
  const data = error.response?.data;
  if (typeof Blob === 'undefined' || !(data instanceof Blob) || !data.type.includes('json')) return;
  try {
    error.response!.data = JSON.parse(await data.text());
  } catch {
    /* corpo ilegível: segue com a mensagem genérica */
  }
}

export function registerApiClientInterceptors(client: ReturnType<typeof axios.create>) {
  client.interceptors.request.use((config) => {
    const { mode, currentUser, token } = useAuthStore.getState();

    const request = config as RetriableRequestConfig;
    const revision = getSessionRevision();
    // A retry belongs to the original identity even if Axios schedules it after a session change.
    if (request._sessionRevision !== undefined && request._sessionRevision !== revision) {
      throw new axios.CanceledError('Session changed');
    }
    request._sessionRevision ??= revision;
    config.timeout = resolveRequestTimeout(config);
    config.headers = config.headers ?? {};

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (mode === 'development' && currentUser?.userId) {
      config.headers[developmentUserHeader] = currentUser.userId;
    }

    return config;
  });

  return client.interceptors.response.use(
    (response) => {
      if ((response.config as RetriableRequestConfig)._sessionRevision !== getSessionRevision()) throw new axios.CanceledError('Session changed');
      if (isHtmlResponse(response)) {
        // Rewrite catch-all do host estático devolvendo index.html: não tratar HTML como JSON.
        throw new AxiosError(HTML_RESPONSE_MESSAGE, 'ERR_HTML_RESPONSE', response.config, response.request, response);
      }
      return response;
    },
    async (error: AxiosError) => {
      await readBlobErrorBody(error);
      if (!axios.isCancel(error)) {
        // API-06: quem exibe `error.message` passa a mostrar o motivo devolvido pelo backend.
        error.message = getApiErrorMessage(error);
      }
      const status = error.response?.status;
      const originalRequest = error.config as RetriableRequestConfig | undefined;

      if (axios.isCancel(error) || (originalRequest?._sessionRevision !== undefined && originalRequest._sessionRevision !== getSessionRevision())) return Promise.reject(new axios.CanceledError('Session changed'));

      if (status === 401 && originalRequest && !originalRequest._retried) {
        originalRequest._retried = true;
        const renewed = await tryRefreshSession(client.defaults.baseURL ?? '');

        if (originalRequest._sessionRevision !== getSessionRevision()) return Promise.reject(new axios.CanceledError('Session changed'));

        if (renewed === REFRESH_UNAVAILABLE) {
          if (!originalRequest._silentError) {
            notify('error', 'Falha na comunicação com a API', 'Não foi possível renovar a sessão. Verifique a conexão e tente novamente.');
          }
          return Promise.reject(error);
        }

        if (renewed) {
          originalRequest.headers.Authorization = `Bearer ${renewed.accessToken}`;
          return client.request(originalRequest);
        }
      }

      if (status === 401) {
        const { mode, clearSession } = useAuthStore.getState();
        clearSession();

        if (mode !== 'disabled') {
          notify('warning', 'Sessão expirada', 'Faça login novamente.');
        }
      }

      if ((!status || status >= 500) && !originalRequest?._silentError) {
        const title = getApiErrorCode(error) === 'LLM_UNAVAILABLE' ? 'Serviço de IA indisponível' : 'Falha na comunicação com a API';
        notify('error', title, error.message);
      }

      return Promise.reject(error);
    }
  );
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  // Sem timeout fixo: o interceptor escolhe por tipo de requisição (REQUEST_TIMEOUTS).
  // Serializa arrays como chaves repetidas (`tiposPessoa=1&tiposPessoa=2`),
  // formato que o model binding do ASP.NET Core entende para filtros multi-select.
  paramsSerializer: { indexes: null }
});

registerApiClientInterceptors(apiClient);
