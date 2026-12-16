import { isSessionRefreshRejected } from './api-error';
import type { AuthTokenResponse } from '../../types/auth';

/** Nome do Web Lock que serializa a renovação entre abas da mesma origem. */
export const REFRESH_LOCK_NAME = 'cf-refresh';
/**
 * Depois de uma recusa definitiva (401/403), novas renovações falham na hora, sem ir à rede,
 * por este período ou até um login bem-sucedido. Uma rajada de refreshes recusados consumia a
 * cota de requisições do IP e o login seguinte recebia 429.
 */
export const REJECTION_MEMO_MS = 30_000;

type RefreshRequest = () => Promise<AuthTokenResponse>;

let inFlight: Promise<AuthTokenResponse> | null = null;

function withCrossTabLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks || typeof locks.request !== 'function') return task();
  return locks.request(REFRESH_LOCK_NAME, task) as Promise<T>;
}

let rejected: { error: unknown; at: number } | null = null;

function rememberRejection(error: unknown): never {
  if (isSessionRefreshRejected(error)) rejected = { error, at: Date.now() };
  throw error;
}

/**
 * Ponto único de renovação da sessão (BUG-36): requisições concorrentes da mesma aba
 * compartilham uma promise; abas diferentes se revezam pelo Web Lock `cf-refresh`,
 * então nunca dois POST /auth/refresh saem com o mesmo cookie. Uma recusa (401/403) é
 * definitiva: não há nova tentativa, e as chamadas seguintes reaproveitam a recusa por
 * {@link REJECTION_MEMO_MS} — quem precisa de sessão vai para o login.
 */
export function refreshSessionOnce(request: RefreshRequest): Promise<AuthTokenResponse> {
  if (rejected && Date.now() - rejected.at < REJECTION_MEMO_MS) {
    return Promise.reject(rejected.error);
  }
  rejected = null;
  inFlight ??= withCrossTabLock(() => request())
    .then((tokens) => {
      rejected = null;
      return tokens;
    }, rememberRejection)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Um login bem-sucedido emite um cookie novo: a recusa anterior deixa de valer. */
export function clearSessionRefreshRejection() {
  rejected = null;
}

/** Apenas para testes. */
export function resetSessionRefreshForTests() {
  inFlight = null;
  rejected = null;
}
