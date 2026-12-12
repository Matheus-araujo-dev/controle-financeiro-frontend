import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { buildContentSecurityPolicy } from './src/security/content-security-policy';
import { assertDeployApiBaseUrl } from './src/security/build-env';
import { VitePWA } from 'vite-plugin-pwa';

/** Chunks grandes de rotas pouco visitadas (gráficos, chat, seletor de cor, exportação). */
export const HEAVY_ROUTE_CHUNKS = [
  '**/assets/RelatoriosPage-*.js',
  '**/assets/AgenteChatPage-*.js',
  '**/assets/ColorPresets-*.js',
  '**/assets/workbook-*.js',
];

const root = fileURLToPath(new URL('.', import.meta.url));
const input = fileURLToPath(new URL('./index.html', import.meta.url));

export default defineConfig(({ command, mode }) => {
  // SEG-05: build de deploy sem URL da API falha aqui, não em produção com HTML no lugar de JSON.
  // ARQ-01: `/api/v1` relativa só passa com o rewrite de proxy em vercel.json.
  if (command === 'build') {
    const vercel = JSON.parse(readFileSync(fileURLToPath(new URL('./vercel.json', import.meta.url)), 'utf8')) as { rewrites?: { source: string; destination: string }[] };
    assertDeployApiBaseUrl({ ...process.env, ...loadEnv(mode, root) }, vercel.rewrites);
  }
  return {
    ...(command === 'build' ? { root } : {}),
    plugins: [
      react(),
      {
        name: 'environment-content-security-policy',
        transformIndexHtml: (html: string) => html.replace('__CONTENT_SECURITY_POLICY__', buildContentSecurityPolicy(command === 'serve', loadEnv(mode, root).VITE_API_BASE_URL)),
      },
      VitePWA({
        registerType: 'prompt',
        devOptions: { enabled: false },
        workbox: {
          importScripts: ['/clear-api-cache.js', '/push-handler.js'],
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          // PERF-07: chunks pesados de rotas pouco usadas ficam fora do precache (o primeiro
          // acesso não paga por eles); entram no cache quando a rota é aberta (runtime abaixo).
          globIgnores: HEAVY_ROUTE_CHUNKS,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/assets/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'route-chunks',
                expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        manifest: false,
      }),
    ],
    build: {
      rollupOptions: {
        ...(command === 'build' ? { input } : {}),
      },
    },
  };
});
