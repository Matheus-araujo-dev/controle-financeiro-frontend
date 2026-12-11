import axios from 'axios';
import type { ApiErrorResponse } from '../../types/api';

const FALLBACK_MESSAGE = 'Não foi possível concluir a solicitação.';

export function getApiErrorMessage(error: unknown): string {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) {
    return error instanceof Error ? error.message : FALLBACK_MESSAGE;
  }

  return error.response?.data?.message ?? error.message ?? FALLBACK_MESSAGE;
}

export function getApiFieldErrors(error: unknown): Record<string, string[]> {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) {
    return {};
  }

  return error.response?.data?.errors ?? {};
}

export function isFaturaIndisponivelError(error: unknown): boolean {
  return axios.isAxiosError<ApiErrorResponse>(error) &&
    error.response?.data?.code === 'FATURA_INDISPONIVEL';
}

export const LLM_INDISPONIVEL_MESSAGE =
  'O serviço de IA está indisponível no momento. Verifique a configuração da LLM ou tente novamente mais tarde.';

export function isLlmUnavailableError(error: unknown): boolean {
  return axios.isAxiosError<ApiErrorResponse>(error) &&
    error.response?.data?.code === 'LLM_UNAVAILABLE';
}

/**
 * A renovação de sessão foi recusada pelo servidor (401/403)? Falha de rede, timeout
 * e 5xx não contam: o refresh token pode continuar válido e a sessão não deve ser encerrada.
 */
export function isSessionRefreshRejected(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null | undefined)?.response?.status;
  return status === 401 || status === 403;
}
