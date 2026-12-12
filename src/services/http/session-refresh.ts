import { isSessionRefreshRejected } from './api-error';
import type { AuthTokenResponse } from '../../types/auth';

/** Nome do Web Lock que serializa a renovação entre abas da mesma origem. */
export const REFRESH_LOCK_NAME = 'cf-refresh';
const SECOND_ATTEMPT_DELAY_MS = 300;

type RefreshRequest = () => Promise<AuthTokenResponse>;

let inFlight: Promise<AuthTokenResponse> | null = null;

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function withCrossTabLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks || typeof locks.request !== 'function') return task();
  return locks.request(REFRESH_LOCK_NAME, task) as Promise<T>;
}

async function requestWithSecondChance(request: RefreshRequest): Promise<AuthTokenResponse> {
  try {
    return await request();
  } catch (error) {
    // O backend gira o refresh token a cada uso. Se outra aba (sem Web Locks) ou outro
    // caminho girou o cookie entre o envio e a resposta, a segunda tentativa já sai com o
    // cookie novo. Só depois dela a recusa é definitiva.
    if (!isSessionRefreshRejected(error)) throw error;
    await wait(SECOND_ATTEMPT_DELAY_MS);
    return request();
  }
}

/**
 * Ponto único de renovação da sessão (BUG-36): requisições concorrentes da mesma aba
 * compartilham uma promise; abas diferentes se revezam pelo Web Lock `cf-refresh`,
 * então nunca dois POST /auth/refresh saem com o mesmo cookie.
 */
export function refreshSessionOnce(request: RefreshRequest): Promise<AuthTokenResponse> {
  inFlight ??= withCrossTabLock(() => requestWithSecondChance(request)).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Apenas para testes. */
export function resetSessionRefreshForTests() {
  inFlight = null;
}
