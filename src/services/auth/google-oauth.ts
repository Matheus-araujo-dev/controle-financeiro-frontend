/**
 * Login Google pelo fluxo implícito (id_token no fragmento) com `state` e `nonce` (SEG-03).
 *
 * - `state` liga a resposta ao clique de login desta aba: sem ele, `/auth/callback#id_token=…`
 *   montado por terceiros entraria na conta de quem montou o link (login CSRF).
 * - `nonce` vai dentro do id_token assinado; comparar com o valor guardado impede reaproveitar
 *   um id_token capturado (histórico, log, extensão) em outra sessão do navegador.
 *
 * A comparação aqui é feita no cliente, sem verificar a assinatura; o nonce também vai ao backend
 * (`POST /auth/google { idToken, nonce }`), que o confere com a claim assinada e o aceita uma única
 * vez. Ver docs/CODE_REVIEW.md, SEG-03.
 */
export const GOOGLE_NONCE_KEY = 'google_nonce';
export const GOOGLE_STATE_KEY = 'google_state';
export const GOOGLE_REDIRECT_FROM_KEY = 'google_redirect_from';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function randomToken(bytes = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type GoogleOAuthOptions = {
  /** E-mail sugerido na tela do Google (reautenticação da conta logada). */
  loginHint?: string;
  /** `select_account` faz o Google pedir a escolha da conta de novo, mesmo com sessão ativa. */
  prompt?: 'select_account' | 'consent';
};

export function buildGoogleOAuthUrl(
  googleClientId: string,
  origin: string = window.location.origin,
  storage: StorageLike = sessionStorage,
  options: GoogleOAuthOptions = {}
): string {
  const nonce = randomToken();
  const state = randomToken();
  storage.setItem(GOOGLE_NONCE_KEY, nonce);
  storage.setItem(GOOGLE_STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: googleClientId,
    redirect_uri: `${origin}/auth/callback`,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state,
    ...(options.loginHint ? { login_hint: options.loginHint } : {}),
    ...(options.prompt ? { prompt: options.prompt } : {})
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Lê o payload de um JWT (sem validar a assinatura). */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const binary = atob(base64);
    const json = new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
    const payload: unknown = JSON.parse(json);
    return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export type GoogleCallbackResult =
  | { ok: true; idToken: string; nonce: string; from: string }
  | { ok: false; reason: string; from: string };

const INVALID_RESPONSE =
  'A resposta do Google não corresponde a este login. Inicie o login novamente por esta tela.';

/**
 * Valida o retorno do Google e consome (apaga) `state`, `nonce` e destino guardados, de modo
 * que cada resposta só seja aceita uma vez.
 */
export function readGoogleCallback(hash: string, storage: StorageLike = sessionStorage): GoogleCallbackResult {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const expectedNonce = storage.getItem(GOOGLE_NONCE_KEY);
  const expectedState = storage.getItem(GOOGLE_STATE_KEY);
  const storedFrom = storage.getItem(GOOGLE_REDIRECT_FROM_KEY);
  const from = storedFrom && storedFrom.startsWith('/') && !storedFrom.startsWith('//') ? storedFrom : '/dashboard';
  storage.removeItem(GOOGLE_NONCE_KEY);
  storage.removeItem(GOOGLE_STATE_KEY);
  storage.removeItem(GOOGLE_REDIRECT_FROM_KEY);

  const error = params.get('error');
  if (error) return { ok: false, reason: error === 'access_denied' ? 'Login cancelado.' : `O Google recusou o login (${error}).`, from };

  const idToken = params.get('id_token');
  if (!idToken) return { ok: false, reason: 'Não foi possível autenticar com o Google.', from };

  if (!expectedState || !expectedNonce || params.get('state') !== expectedState) {
    return { ok: false, reason: INVALID_RESPONSE, from };
  }

  const payload = decodeJwtPayload(idToken);
  if (!payload || payload.nonce !== expectedNonce) {
    return { ok: false, reason: INVALID_RESPONSE, from };
  }

  return { ok: true, idToken, nonce: expectedNonce, from };
}
