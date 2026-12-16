import axios, { type AxiosInstance } from 'axios';
import { apiClient } from './api-client';
import { clearSessionRefreshRejection, refreshSessionOnce } from './session-refresh';
import type { AuthTokenResponse } from '../../types/auth';
import type { GoogleLoginRequest } from '../../types/generated/api';

// Cliente sem interceptors: evita loop de refresh dentro do próprio fluxo de auth.
// Criado sob demanda para não depender do api-client no carregamento do módulo (testes o mockam).
let bareClient: AxiosInstance | null = null;

function getBareClient(): AxiosInstance {
  bareClient ??= axios.create({
    baseURL: apiClient?.defaults?.baseURL ?? '/api/v1',
    timeout: 10000
  });
  return bareClient;
}

/**
 * `nonce` é o valor gerado neste navegador no clique de login (SEG-03): o backend exige que seja
 * igual à claim `nonce` do id_token assinado e aceita cada nonce uma única vez.
 */
export async function loginWithGoogle(idToken: string, nonce?: string): Promise<AuthTokenResponse> {
  const body: GoogleLoginRequest = nonce ? { idToken, nonce } : { idToken };
  const { data } = await getBareClient().post<AuthTokenResponse>('/auth/google', body, { withCredentials: true });
  clearSessionRefreshRejection();
  return data;
}

export function refreshSession(): Promise<AuthTokenResponse> {
  // Refresh token é enviado automaticamente via HttpOnly Cookie. Mesmo ponto único de
  // renovação do interceptor (BUG-36): nunca dois refresh simultâneos com o mesmo cookie.
  return refreshSessionOnce(async () => {
    const { data } = await getBareClient().post<AuthTokenResponse>('/auth/refresh', {}, { withCredentials: true });
    return data;
  });
}

/**
 * Encerra a sessão no servidor (o backend limpa o cookie do refresh token). Nunca lança: a saída
 * local acontece de qualquer forma. Devolve `false` quando o servidor não confirmou — 403 (o
 * backend recusa logout vindo de origem fora do CORS, SEG-37), falha de rede ou 5xx —, caso em
 * que o cookie pode continuar válido e quem chama deve impedir a renovação silenciosa.
 */
export async function logoutSession(timeoutMs?: number): Promise<boolean> {
  try {
    await apiClient.post('/auth/logout', {}, { withCredentials: true, ...(timeoutMs ? { timeout: timeoutMs } : {}) });
    return true;
  } catch {
    return false;
  }
}
