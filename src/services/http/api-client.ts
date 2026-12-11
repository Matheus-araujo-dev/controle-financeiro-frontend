import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { getApiErrorMessage, isSessionRefreshRejected } from './api-error';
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

type RetriableRequestConfig = InternalAxiosRequestConfig & { _retried?: boolean; _silentError?: boolean; _sessionRevision?: number };

let refreshRevision = -1;
// Renovação que não chegou a ser respondida (rede, timeout, 5xx): a sessão continua valendo.
const REFRESH_UNAVAILABLE = 'unavailable';
type RefreshResult = AuthTokenResponse | typeof REFRESH_UNAVAILABLE | null;
let refreshPromise: Promise<RefreshResult> | null = null;

async function tryRefreshSession(baseURL: string): Promise<RefreshResult> {
  const revision = getSessionRevision();
  if (refreshRevision !== revision) { refreshPromise = null; refreshRevision = revision; }
  // Refresh token is sent automatically via HttpOnly cookie — no body needed.
  // Compartilha uma única renovação entre requisições concorrentes que tomaram 401.
  refreshPromise ??= axios
    .post<AuthTokenResponse>(`${baseURL}/auth/refresh`, {}, { timeout: 10000, withCredentials: true })
    .then((response) => {
      if (revision !== getSessionRevision()) return null;
      useAuthStore.getState().applyTokenResponse(response.data);
      return response.data;
    })
    .catch((error: unknown) => (isSessionRefreshRejected(error) ? null : REFRESH_UNAVAILABLE))
    .finally(() => {
      if (refreshRevision === revision) refreshPromise = null;
    });

  return refreshPromise;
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
      return response;
    },
    async (error: AxiosError) => {
      const status = error.response?.status;
      const originalRequest = error.config as RetriableRequestConfig | undefined;

      if (axios.isCancel(error) || (originalRequest?._sessionRevision !== undefined && originalRequest._sessionRevision !== getSessionRevision())) return Promise.reject(new axios.CanceledError('Session changed'));

      if (status === 401 && originalRequest && !originalRequest._retried) {
        originalRequest._retried = true;
        const renewed = await tryRefreshSession(client.defaults.baseURL ?? '');

        if (originalRequest._sessionRevision !== getSessionRevision()) return Promise.reject(new axios.CanceledError('Session changed'));

        if (renewed === REFRESH_UNAVAILABLE) {
          if (!originalRequest._silentError) {
            notify('error', 'Falha na comunicacao com a API', 'Não foi possível renovar a sessão. Verifique a conexão e tente novamente.');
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
        notify('error', 'Falha na comunicacao com a API', getApiErrorMessage(error));
      }

      return Promise.reject(error);
    }
  );
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  timeout: 10000,
  // Serializa arrays como chaves repetidas (`tiposPessoa=1&tiposPessoa=2`),
  // formato que o model binding do ASP.NET Core entende para filtros multi-select.
  paramsSerializer: { indexes: null }
});

registerApiClientInterceptors(apiClient);
