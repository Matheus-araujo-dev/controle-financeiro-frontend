import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type HeaderRule = { source: string; headers: { key: string; value: string }[] };
type VercelConfig = { rewrites: { source: string; destination: string }[]; headers: HeaderRule[] };

const config = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as VercelConfig;

// `source` da Vercel é path-to-regexp; os grupos usados aqui são expressões regulares comuns.
const matches = (source: string, path: string) => new RegExp(`^${source}$`).test(path);

function headersFor(path: string) {
  return config.headers
    .filter((rule) => matches(rule.source, path))
    .flatMap((rule) => rule.headers);
}

describe('vercel.json (SEG-05)', () => {
  it('não devolve index.html para /api/*, chunks ausentes em /assets/* nem ícones', () => {
    const rewrite = config.rewrites.find((rule) => rule.destination === '/index.html')!;
    expect(matches(rewrite.source, '/dashboard')).toBe(true);
    expect(matches(rewrite.source, '/contas-pagar/123')).toBe(true);
    expect(matches(rewrite.source, '/api/v1/contas-pagar')).toBe(false);
    expect(matches(rewrite.source, '/assets/index-antigo.js')).toBe(false);
    expect(matches(rewrite.source, '/icons/inexistente.png')).toBe(false);
  });

  it('cada caminho recebe exatamente um Cache-Control, sem depender da ordem das regras', () => {
    const cacheControl = (path: string) => headersFor(path).filter((header) => header.key === 'Cache-Control').map((h) => h.value);
    expect(cacheControl('/assets/index-abc.js')).toEqual(['public, max-age=31536000, immutable']);
    expect(cacheControl('/icons/icon-192.png')).toEqual(['public, max-age=604800']);
    expect(cacheControl('/')).toEqual(['no-cache']);
    expect(cacheControl('/index.html')).toEqual(['no-cache']);
    expect(cacheControl('/sw.js')).toEqual(['no-cache']);
    expect(cacheControl('/push-handler.js')).toEqual(['no-cache']);
    expect(cacheControl('/manifest.json')).toEqual(['no-cache']);
    // Fontes ficam em cache longo mesmo sem service worker (R2-FE-29).
    expect(cacheControl('/fonts/inter-latin-var.woff2')).toEqual(['public, max-age=2592000, stale-while-revalidate=31536000']);
  });

  it('envia frame-ancestors e Permissions-Policy por header em todas as respostas', () => {
    const keys = headersFor('/dashboard').map((header) => header.key);
    expect(keys).toEqual(expect.arrayContaining(['Content-Security-Policy', 'Permissions-Policy', 'X-Frame-Options', 'X-Content-Type-Options']));
    const csp = headersFor('/').find((header) => header.key === 'Content-Security-Policy')!.value;
    expect(csp).toContain("frame-ancestors 'none'");
    // A política completa continua no <meta> gerado no build; o header só acrescenta restrições.
    expect(csp).not.toMatch(/script-src|connect-src|img-src/);
  });

  it('um rewrite de proxy da API (ARQ-01), quando existir, vem antes do catch-all e aponta para https', () => {
    const proxyIndex = config.rewrites.findIndex((rule) => rule.source.startsWith('/api/'));
    if (proxyIndex < 0) return;
    const spaIndex = config.rewrites.findIndex((rule) => rule.destination === '/index.html');
    expect(proxyIndex).toBeLessThan(spaIndex);
    expect(config.rewrites[proxyIndex].destination).toMatch(/^https:\/\/[^/]+\/api\//);
  });
});

