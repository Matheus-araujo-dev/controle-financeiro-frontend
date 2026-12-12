import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8');

describe('fontes e precache do PWA (PERF-07)', () => {
  it('carrega as folhas do Google Fonts com CORS e preconnect, sem @import duplicado no CSS', () => {
    const html = read('index.html');
    const fontLinks = html.match(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/g) ?? [];
    expect(fontLinks.length).toBeGreaterThan(0);
    for (const link of fontLinks) expect(link).toContain('crossorigin="anonymous"');
    expect(html).toContain('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />');
    expect(read('src/styles/theme.css')).not.toMatch(/@import url\(['"]?https:\/\/fonts\.googleapis/);
  });

  it('deixa os chunks pesados de rota fora do precache e guarda as fontes no cache', () => {
    const config = read('vite.config.ts');
    expect(config).toContain('globIgnores: HEAVY_ROUTE_CHUNKS');
    for (const chunk of ['RelatoriosPage', 'AgenteChatPage']) expect(config).toContain(`'**/assets/${chunk}-*.js'`);
    expect(config).toContain("handler: 'StaleWhileRevalidate'");
    expect(config).toContain('cacheableResponse: { statuses: [0, 200] }');
  });
});
