/**
 * Sem `VITE_API_BASE_URL` o cliente cai no próprio host do frontend (`/api/v1`), e o rewrite
 * do host estático devolveria HTML 200 no lugar de JSON (SEG-05). No build de produção da Vercel
 * (`VERCEL_ENV=production`, ou `REQUIRE_API_BASE_URL=true`) a variável passa a ser obrigatória e https.
 */
export function assertDeployApiBaseUrl(env: Record<string, string | undefined>) {
  const deployBuild = env.VERCEL_ENV === 'production' || env.REQUIRE_API_BASE_URL === 'true';
  if (!deployBuild) return;

  const value = (env.VITE_API_BASE_URL ?? '').trim();
  if (!value) {
    throw new Error('VITE_API_BASE_URL é obrigatória no build de deploy: sem ela o app chamaria a API no próprio host do frontend.');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`VITE_API_BASE_URL inválida: "${value}". Informe a URL absoluta da API (ex.: https://api.exemplo.com/api/v1).`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`VITE_API_BASE_URL precisa usar https no build de deploy (recebido: ${url.protocol}).`);
  }
}
