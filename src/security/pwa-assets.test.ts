import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildContentSecurityPolicy } from './content-security-policy';

const root = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

describe('fontes e precache do PWA (PERF-07)', () => {
  it('fontes auto-hospedadas: nada do Google Fonts no HTML, no CSS, na CSP nem no service worker', () => {
    const html = read('index.html');
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(read('vite.config.ts')).not.toMatch(/fonts\\?\.\(?googleapis/);
    const css = read('src/styles/theme.css');
    expect(css).not.toMatch(/@import url\(['"]?https:/);
    for (const file of ['inter-latin-var.woff2', 'plus-jakarta-sans-latin-var.woff2', 'material-symbols-outlined.woff2']) {
      expect(css).toContain(`url('/fonts/${file}')`);
      expect(existsSync(resolve(root, 'public/fonts', file))).toBe(true);
    }
    const policy = buildContentSecurityPolicy(false);
    expect(policy).not.toContain('fonts.googleapis.com');
    expect(policy).not.toContain('fonts.gstatic.com');
  });

  it('pré-carrega a fonte de ícones (sem ela a UI mostraria "menu", "logout" como texto)', () => {
    expect(read('index.html')).toContain('<link rel="preload" href="/fonts/material-symbols-outlined.woff2" as="font" type="font/woff2" crossorigin />');
  });

  it('todo ícone literal usado no código está no subset auto-hospedado', () => {
    const subset = new Set(JSON.parse(read('src/styles/material-symbols-icons.json')) as string[]);
    const missing = new Set<string>();
    for (const file of sourceFiles(resolve(root, 'src'))) {
      const source = readFileSync(file, 'utf8');
      const patterns = [
        /material-symbols-outlined[^>]*>\s*([a-z][a-z0-9_]+)\s*</g,
        /\bicon(?:Name)?\s*[:=]\s*['"]([a-z][a-z0-9_]+)['"]/g,
      ];
      for (const pattern of patterns) {
        for (const match of source.matchAll(pattern)) if (!subset.has(match[1])) missing.add(`${match[1]} (${file.replace(root, '')})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('deixa os chunks pesados de rota fora do precache e guarda as fontes no precache', () => {
    const config = read('vite.config.ts');
    expect(config).toContain('globIgnores: HEAVY_ROUTE_CHUNKS');
    for (const chunk of ['RelatoriosPage', 'AgenteChatPage']) expect(config).toContain(`'**/assets/${chunk}-*.js'`);
    expect(config).toContain("handler: 'StaleWhileRevalidate'");
    expect(config).toMatch(/globPatterns: \[[^\]]*woff2/);
  });
});

describe('manifesto e ícones do PWA (UX-M-12)', () => {
  const manifest = JSON.parse(read('public/manifest.json')) as Record<string, unknown> & {
    screenshots?: unknown[];
    icons: { src: string; purpose: string; type: string }[];
    shortcuts: { url: string }[];
  };

  it('tem id, nome curto legível, sem orientação travada e com atalho de lançamento rápido', () => {
    expect(manifest.id).toBe('/');
    expect(manifest.short_name).toBe('Finanças');
    expect(manifest.orientation).toBeUndefined();
    expect(manifest.theme_color).toBe('#0d0f11');
    expect(manifest.shortcuts.map((s) => s.url)).toContain('/dashboard?lancar=1');
  });

  it('maskable é um PNG próprio (com zona de segurança) e o SVG não é declarado maskable', () => {
    expect(manifest.icons.some((i) => i.purpose === 'maskable' && i.type === 'image/svg+xml')).toBe(false);
    const any = readFileSync(resolve(root, 'public/icons/icon-512.png'));
    const maskable = readFileSync(resolve(root, 'public/icons/icon-maskable-512.png'));
    expect(any.equals(maskable)).toBe(false);
  });

  it('tem capturas de tela reais (estreita e larga) em JPEG, fora do precache, com tamanho declarado correto', () => {
    const shots = (manifest.screenshots ?? []) as { src: string; sizes: string; type: string; form_factor?: string; label?: string }[];
    expect(shots.map((s) => s.form_factor ?? 'narrow').sort()).toEqual(expect.arrayContaining(['narrow', 'wide']));
    for (const shot of shots) {
      expect(shot.type).toBe('image/jpeg');
      expect(shot.label).toBeTruthy();
      const file = readFileSync(resolve(root, 'public', shot.src.replace(/^\//, '')));
      // Dimensões lidas do marcador SOF do JPEG.
      let i = 2;
      let size = '';
      while (i < file.length) {
        const marker = file[i + 1];
        const len = file.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xc2) {
          size = `${file.readUInt16BE(i + 7)}x${file.readUInt16BE(i + 5)}`;
          break;
        }
        i += 2 + len;
      }
      expect(size).toBe(shot.sizes);
    }
    // JPEG não entra no precache do service worker (só baixa quando o navegador mostra a instalação).
    expect(read('vite.config.ts')).not.toMatch(/globPatterns:[^\n]*jpe?g/);
  });

  it('index.html: apple-touch-icon em PNG, título "Finanças" e theme-color por esquema de cor', () => {
    const html = read('index.html');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Finanças" />');
    expect(html).toContain('<meta name="theme-color" content="#0d0f11" media="(prefers-color-scheme: dark)" />');
    expect(html).toContain('<meta name="theme-color" content="#f3f5f4" media="(prefers-color-scheme: light)" />');
  });
});
