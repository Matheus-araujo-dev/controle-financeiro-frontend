import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyResolvedTheme, readThemePreference, resolveTheme, THEME_COLORS, useThemeStore } from './theme-store';

function mockPrefersLight(light: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: query === '(prefers-color-scheme: light)' ? light : false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList);
}

describe('theme-store (UX-W-03/PROD-07)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('usa "system" quando não há preferência salva ou o valor é inválido', () => {
    expect(readThemePreference()).toBe('system');
    localStorage.setItem('theme-preference', 'roxo');
    expect(readThemePreference()).toBe('system');
    localStorage.setItem('theme-preference', 'light');
    expect(readThemePreference()).toBe('light');
  });

  it('resolve "system" pela preferência do sistema operacional', () => {
    mockPrefersLight(true);
    expect(resolveTheme('system')).toBe('light');
    mockPrefersLight(false);
    expect(resolveTheme('system')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
  });

  it('aplica data-theme, color-scheme e a cor da barra do navegador', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);

    applyResolvedTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(meta.content).toBe(THEME_COLORS.light);

    applyResolvedTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(meta.content).toBe(THEME_COLORS.dark);
  });

  it('setPreference persiste e aplica o tema resolvido', () => {
    mockPrefersLight(false);
    useThemeStore.getState().setPreference('light');
    expect(localStorage.getItem('theme-preference')).toBe('light');
    expect(useThemeStore.getState().resolved).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    useThemeStore.getState().setPreference('system');
    expect(useThemeStore.getState().resolved).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
