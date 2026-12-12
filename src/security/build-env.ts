export type HostRewrite = { source: string; destination: string };

/** Rewrite do host estático que encaminha `/api/*` para a API em https (proxy same-origin, ARQ-01). */
export function findApiProxyRewrite(rewrites: HostRewrite[] = []) {
  return rewrites.find((rule) => /^\/api\//.test(rule.source) && /^https:\/\//.test(rule.destination));
}

/**
 * Sem `VITE_API_BASE_URL` o cliente cai no próprio host do frontend (`/api/v1`), e o rewrite
 * do host estático devolveria HTML 200 no lugar de JSON (SEG-05). No build de produção da Vercel
 * (`VERCEL_ENV=production`, ou `REQUIRE_API_BASE_URL=true`) a variável passa a ser obrigatória e:
 * - absoluta em https (API em outro site; refresh token em cookie third-party), ou
 * - relativa (`/api/v1`) quando `vercel.json` tem o rewrite `/api/*` → API em https (ARQ-01: API
 *   same-origin, cookie first-party). Sem esse rewrite a relativa é recusada.
 */
export function assertDeployApiBaseUrl(env: Record<string, string | undefined>, rewrites: HostRewrite[] = []) {
  const deployBuild = env.VERCEL_ENV === 'production' || env.REQUIRE_API_BASE_URL === 'true';
  if (!deployBuild) return;

  const value = (env.VITE_API_BASE_URL ?? '').trim();
  if (!value) {
    throw new Error('VITE_API_BASE_URL é obrigatória no build de deploy: sem ela o app chamaria a API no próprio host do frontend.');
  }

  if (value.startsWith('/')) {
    if (!/^\/api\/v\d+$/.test(value)) {
      throw new Error(`VITE_API_BASE_URL relativa precisa ser /api/v1 (recebido: "${value}").`);
    }
    if (!findApiProxyRewrite(rewrites)) {
      throw new Error('VITE_API_BASE_URL relativa exige em vercel.json o rewrite "/api/:path*" → "https://<api>/api/:path*" antes do catch-all.');
    }
    return;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`VITE_API_BASE_URL inválida: "${value}". Informe a URL absoluta da API (ex.: https://api.exemplo.com/api/v1) ou /api/v1 com o rewrite de proxy.`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`VITE_API_BASE_URL precisa usar https no build de deploy (recebido: ${url.protocol}).`);
  }
}
