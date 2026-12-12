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
const MAX_FIELD_MESSAGES = 3;

const SAFE_METHODS = new Set(['get', 'head', 'options']);

function isTimeout(error: { code?: string }) {
  return error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
}

function backendData(error: unknown): ApiErrorResponse | undefined {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) return undefined;
  const data = error.response?.data;
  return data && typeof data === 'object' && !(typeof Blob !== 'undefined' && data instanceof Blob) ? data : undefined;
}

/** Mensagens por campo devolvidas pelo backend (400 VALIDATION_ERROR), na ordem recebida. */
export function getApiFieldErrors(error: unknown): Record<string, string[]> {
  const errors = backendData(error)?.errors;
  return errors && typeof errors === 'object' ? errors : {};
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
  const message = typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : undefined;
  if (message) {
    const details = [...new Set(Object.values(getApiFieldErrors(error)).flat())]
      .filter((detail) => typeof detail === 'string' && detail.trim() && detail.trim() !== message)
      .slice(0, MAX_FIELD_MESSAGES);
    return details.length > 0 ? `${message} ${details.join(' ')}` : message;
  }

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
