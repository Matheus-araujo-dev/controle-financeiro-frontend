import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { theme } from 'antd';
import { buildAntdTheme, THEME_TOKENS } from './theme-tokens';

const css = readFileSync(resolve(__dirname, '../styles/theme.css'), 'utf8');

function block(selector: string) {
  const start = css.indexOf(`${selector} {`);
  return css.slice(start, css.indexOf('\n}', start));
}

describe('tokens de tema (UX-W-03/PROD-07)', () => {
  it.each([
    ['dark', '@theme'],
    ['light', ":root[data-theme='light']"],
  ] as const)('valores do antd (%s) são os mesmos do theme.css', (mode, selector) => {
    const cssBlock = block(selector);
    for (const [name, value] of Object.entries(THEME_TOKENS[mode])) {
      expect(cssBlock, `--color-${name}`).toContain(`--color-${name}: ${value};`);
    }
  });

  it('info tem cor própria, diferente de primary/success, nos dois temas', () => {
    for (const mode of ['dark', 'light'] as const) {
      expect(THEME_TOKENS[mode].info).not.toBe(THEME_TOKENS[mode].primary);
      expect(THEME_TOKENS[mode].info).not.toBe(THEME_TOKENS[mode].success);
    }
  });

  it('interface sem azul: o canal azul nunca é o mais forte (paleta oficial)', () => {
    const cores = [...css.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => m[1]);
    expect(cores.length).toBeGreaterThan(50);
    for (const hex of cores) {
      const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
      expect(b, `#${hex}`).toBeLessThanOrEqual(Math.max(r, g));
    }
  });

  it('ícone com nome fora do subset não estoura a largura do layout (vira texto longo)', () => {
    const icon = block('  .material-symbols-outlined');
    expect(icon).toContain('max-width: 1em;');
    expect(icon).toContain('overflow: hidden;');
  });

  it('ação do Alert empilha abaixo do texto no celular (UX-M-10)', () => {
    expect(css).toMatch(/@media \(max-width: 639px\) \{\s*\.ant-alert:has/);
    expect(css).toContain('min-height: 44px;');
  });

  it('não há bloco :root duplicado redefinindo os tokens do tema escuro (LMP-01)', () => {
    expect(css.match(/--color-primary:/g)).toHaveLength(2);
  });

  it('usa o algoritmo do antd de acordo com o tema', () => {
    expect(buildAntdTheme('dark').algorithm).toBe(theme.darkAlgorithm);
    expect(buildAntdTheme('light').algorithm).toBe(theme.defaultAlgorithm);
    expect(buildAntdTheme('light').token?.colorPrimary).toBe(THEME_TOKENS.light.primary);
    expect(buildAntdTheme('light').token?.colorBgBase).toBe(THEME_TOKENS.light.surface);
  });
});
