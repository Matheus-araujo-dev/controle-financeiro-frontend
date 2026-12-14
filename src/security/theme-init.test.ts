import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'public/theme-init.js'), 'utf8');
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

function run(stored: string | null, systemLight: boolean) {
  document.documentElement.removeAttribute('data-theme');
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = '#000000';
  meta.setAttribute('media', '(prefers-color-scheme: dark)');
  document.head.appendChild(meta);
  if (stored === null) localStorage.removeItem('theme-preference');
  else localStorage.setItem('theme-preference', stored);
  const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: systemLight } as MediaQueryList);
  new Function(source)();
  matchMedia.mockRestore();
  return { theme: document.documentElement.dataset.theme, meta };
}

describe('theme-init.js (R2-FE-30)', () => {
  afterEach(() => localStorage.removeItem('theme-preference'));

  it('aplica a preferência salva antes do bundle', () => {
    const { theme, meta } = run('light', false);
    expect(theme).toBe('light');
    expect(meta.content).toBe('#f3f5f4');
    expect(meta.hasAttribute('media')).toBe(false);
    expect(run('dark', true).theme).toBe('dark');
  });

  it('sem preferência (ou valor inválido) segue o sistema', () => {
    expect(run(null, true).theme).toBe('light');
    expect(run('roxo', false).theme).toBe('dark');
    expect(run('system', true).theme).toBe('light');
  });

  it('index.html carrega o script externo antes do bundle e traz o esqueleto inicial', () => {
    expect(html.indexOf('<script src="/theme-init.js"></script>')).toBeGreaterThan(-1);
    expect(html.indexOf('/theme-init.js')).toBeLessThan(html.indexOf('/src/main.tsx'));
    expect(html).toContain('class="boot-shell"');
    // A CSP não permite script inline.
    expect(html).not.toContain('<script>');
  });
});
