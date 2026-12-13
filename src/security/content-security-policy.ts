/**
 * Meta policy is generated at build time from the same API origin as Axios.
 *
 * - SEG-06: o login Google é por redirect de página inteira (`services/auth/google-oauth.ts`), que a CSP
 *   não restringe; não há Google Identity Services, então `accounts.google.com` não entra em nenhuma diretiva.
 *   Fontes são auto-hospedadas (PERF-07): `style-src`/`font-src` não liberam o Google Fonts.
 *   `img-src` aceita só o próprio app, `data:`/`blob:`, a API (arquivos do agente) e os avatares do Google.
 * - ARQ-01: `VITE_API_BASE_URL` relativa (`/api/v1`, API atrás do rewrite do host estático) é same-origin:
 *   `connect-src` fica em `'self'`.
 */
export function apiOriginForPolicy(apiBaseUrl?: string) {
  const value = apiBaseUrl?.trim();
  if (!value || value.startsWith('/')) return '';
  return new URL(value).origin;
}

export function buildContentSecurityPolicy(development: boolean, apiBaseUrl?: string) {
  const apiOrigin = apiOriginForPolicy(apiBaseUrl);
  const local = development ? 'http://localhost:* https://localhost:* ws://localhost:* wss://localhost:* http://127.0.0.1:* https://127.0.0.1:* ws://127.0.0.1:* wss://127.0.0.1:*' : '';
  const sources = (...values: string[]) => values.filter(Boolean).join(' ');
  return [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    development ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
    `connect-src ${sources("'self'", apiOrigin, local)}`,
    "frame-src 'none'",
    `img-src ${sources("'self'", 'data:', 'blob:', apiOrigin, 'https://*.googleusercontent.com', development ? 'http://localhost:* http://127.0.0.1:*' : '')}`,
    "form-action 'self'", "worker-src 'self'",
  ].join('; ') + ';';
}
