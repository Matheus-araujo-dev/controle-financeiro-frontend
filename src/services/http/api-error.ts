import axios from 'axios';
import type { ApiErrorResponse } from '../../types/api';

export const API_ERROR_FALLBACK_MESSAGE = 'Não foi possível concluir a solicitação.';
const FALLBACK_MESSAGE = API_ERROR_FALLBACK_MESSAGE;
export const TIMEOUT_MUTATION_MESSAGE =
  'O servidor não respondeu a tempo e não foi possível confirmar se a operação foi concluída. Verifique antes de repetir.';
export const TIMEOUT_QUERY_MESSAGE = 'O servidor demorou para responder. Tente novamente.';
export const NETWORK_ERROR_MESSAGE = 'Sem conexão com o servidor. Verifique a conexão e tente novamente.';
export const HTML_RESPONSE_MESSAGE =
  'A API respondeu com uma página HTML em vez de dados. Verifique o endereço da API configurado (VITE_API_BASE_URL).';
export const RATE_LIMIT_MESSAGE = 'Muitas requisições em pouco tempo. Aguarde alguns instantes e tente de novo.';
export const PAYLOAD_TOO_LARGE_MESSAGE = 'O arquivo é maior que o limite aceito pelo servidor. Envie um arquivo menor.';
const MAX_FIELD_MESSAGES = 3;
const MAX_RETRY_AFTER_SECONDS = 24 * 60 * 60;

const SAFE_METHODS = new Set(['get', 'head', 'options']);

function isTimeout(error: { code?: string }) {
  return error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
}

function backendData(error: unknown): ApiErrorResponse | undefined {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) return undefined;
  const data = error.response?.data;
  return data && typeof data === 'object' && !(typeof Blob !== 'undefined' && data instanceof Blob) ? data : undefined;
}

/** Títulos genéricos de ProblemDetails do ASP.NET que não dizem nada ao usuário. */
const GENERIC_PROBLEM_TITLES = /^(one or more validation errors occurred\.?|bad request|internal server error|forbidden|conflict|not found|unauthorized)$/i;

/** `message` do contrato da API ou, em ProblemDetails (RFC 7807), `detail` e depois `title`. */
function problemMessage(data: ApiErrorResponse | undefined): string | undefined {
  const raw = data as (Record<string, unknown> | undefined);
  for (const key of ['message', 'detail', 'title'] as const) {
    const value = raw?.[key];
    if (typeof value !== 'string' || !value.trim()) continue;
    if (key === 'title' && GENERIC_PROBLEM_TITLES.test(value.trim())) continue;
    return value.trim();
  }
  return undefined;
}

/** Mensagens por campo devolvidas pelo backend (400 VALIDATION_ERROR), na ordem recebida. */
export function getApiFieldErrors(error: unknown): Record<string, string[]> {
  const errors = backendData(error)?.errors;
  return errors && typeof errors === 'object' ? errors : {};
}

/**
 * Segundos indicados pelo header `Retry-After` de uma resposta 429 (o backend manda o valor em
 * segundos). Data HTTP também é aceita; valor ausente ou ilegível devolve `undefined`.
 */
export function getRetryAfterSeconds(error: unknown): number | undefined {
  if (!axios.isAxiosError(error) || error.response?.status !== 429) return undefined;
  const headers = error.response.headers as Record<string, unknown> | { get?: (name: string) => unknown } | undefined;
  const raw = typeof (headers as { get?: unknown })?.get === 'function'
    ? (headers as { get: (name: string) => unknown }).get('retry-after')
    : (headers as Record<string, unknown> | undefined)?.['retry-after'];
  if (raw === undefined || raw === null || String(raw).trim() === '') return undefined;
  const text = String(raw).trim();
  const seconds = /^\d+$/.test(text) ? Number(text) : Math.ceil((Date.parse(text) - Date.now()) / 1000);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS);
}

function retryAfterSuffix(error: unknown): string {
  const seconds = getRetryAfterSeconds(error);
  if (seconds === undefined) return '';
  if (seconds >= 120) return ` Tente de novo em ${Math.ceil(seconds / 60)} minutos.`;
  return ` Tente de novo em ${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}.`;
}

/**
 * Texto para o usuário a partir de qualquer erro de requisição: a `message` do backend
 * (com as primeiras mensagens por campo, quando houver), ou um texto em português para
 * timeout e falha de rede — nunca "Request failed with status code 4xx".
 */
export function getApiErrorMessage(error: unknown): string {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) {
    return error instanceof Error && error.message ? error.message : FALLBACK_MESSAGE;
  }

  const data = backendData(error);
  const message = problemMessage(data);
  const status = error.response?.status;
  // Limite de requisições (rate limit): sempre uma frase amigável, com o tempo de espera quando houver.
  if (status === 429) return `${message ?? RATE_LIMIT_MESSAGE}${retryAfterSuffix(error)}`;
  if (status === 413 && !message) return PAYLOAD_TOO_LARGE_MESSAGE;
  if (message) {
    const details = [...new Set(Object.values(getApiFieldErrors(error)).flat())]
      .filter((detail) => typeof detail === 'string' && detail.trim() && detail.trim() !== message)
      .slice(0, MAX_FIELD_MESSAGES);
    return details.length > 0 ? `${message} ${details.join(' ')}` : message;
  }

  // Só erros por campo (sem `message`/`detail`): mostra os próprios textos em vez da frase genérica.
  const fieldMessages = [...new Set(Object.values(getApiFieldErrors(error)).flat())]
    .filter((detail) => typeof detail === 'string' && detail.trim())
    .slice(0, MAX_FIELD_MESSAGES);
  if (fieldMessages.length > 0) return fieldMessages.join(' ');

  if (error.response) {
    // Resposta sem o contrato padrão (proxy, HTML, corpo vazio): a mensagem já normalizada
    // pelo interceptor, ou uma genérica — nunca o texto técnico do Axios.
    return error.message && !/^Request failed with status code/.test(error.message) ? error.message : FALLBACK_MESSAGE;
  }

  if (isTimeout(error)) {
    const method = (error.config?.method ?? 'get').toLowerCase();
    return SAFE_METHODS.has(method) ? TIMEOUT_QUERY_MESSAGE : TIMEOUT_MUTATION_MESSAGE;
  }

  if (error.code === 'ERR_NETWORK') return NETWORK_ERROR_MESSAGE;

  return error.message || FALLBACK_MESSAGE;
}

export function getApiErrorCode(error: unknown): string | undefined {
  return backendData(error)?.code ?? undefined;
}

/** Conta em aberto parecida devolvida pelo aviso de duplicata do backend (409 CONTA_DUPLICADA). */
export type ContaDuplicadaItem = {
  id: string;
  descricao: string;
  pessoaNome: string;
  valorLiquido: number;
  dataVencimento: string;
  statusNome: string;
  statusCodigo: string;
};

/** Contas parecidas do aviso de duplicata, ou `null` se o erro não é esse aviso. */
export function getContasDuplicadas(error: unknown): ContaDuplicadaItem[] | null {
  if (getApiErrorCode(error) !== 'CONTA_DUPLICADA') return null;
  const lista = (backendData(error) as { duplicadas?: unknown } | undefined)?.duplicadas;
  return Array.isArray(lista) ? (lista as ContaDuplicadaItem[]) : [];
}

export function isFaturaIndisponivelError(error: unknown): boolean {
  return getApiErrorCode(error) === 'FATURA_INDISPONIVEL';
}

export const LLM_INDISPONIVEL_MESSAGE =
  'O serviço de IA está indisponível no momento. Verifique a configuração da LLM ou tente novamente mais tarde.';

export function isLlmUnavailableError(error: unknown): boolean {
  return getApiErrorCode(error) === 'LLM_UNAVAILABLE';
}

/**
 * A renovação de sessão foi recusada pelo servidor (401/403)? Falha de rede, timeout
 * e 5xx não contam: o refresh token pode continuar válido e a sessão não deve ser encerrada.
 */
export function isSessionRefreshRejected(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null | undefined)?.response?.status;
  return status === 401 || status === 403;
}
