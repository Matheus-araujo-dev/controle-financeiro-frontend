import { create } from 'zustand';

/**
 * Tema da interface (UX-W-03/PROD-07). A preferência é do aparelho, não do usuário
 * logado, então fica em `localStorage` sem escopo de sessão. "system" segue o
 * `prefers-color-scheme` do sistema operacional.
 */
export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'theme-preference';
const LIGHT_QUERY = '(prefers-color-scheme: light)';

/** Cor da barra do navegador/PWA = superfície de cada tema (mesmos valores de `theme.css`). */
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  dark: '#0d0f11',
  light: '#f3f5f4',
};

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    /* storage indisponível: segue o sistema */
  }
  return 'system';
}

function systemPrefersLight(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(LIGHT_QUERY).matches
    : false;
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'system') return systemPrefersLight() ? 'light' : 'dark';
  return preference;
}

export function applyResolvedTheme(theme: ResolvedTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document.head
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => {
      meta.content = THEME_COLORS[theme];
      meta.removeAttribute('media');
    });
}

type ThemeState = {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
  /** Recalcula "system" quando o sistema operacional troca de tema. */
  syncWithSystem: () => void;
};

const initialPreference = readThemePreference();

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: initialPreference,
  resolved: resolveTheme(initialPreference),
  setPreference: (preference) => {
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      /* ignora: vale só nesta aba */
    }
    const resolved = resolveTheme(preference);
    applyResolvedTheme(resolved);
    set({ preference, resolved });
  },
  syncWithSystem: () => {
    const { preference } = get();
    if (preference !== 'system') return;
    const resolved = resolveTheme(preference);
    applyResolvedTheme(resolved);
    set({ resolved });
  },
}));

/** Aplica o tema antes do primeiro render e acompanha a troca de tema do sistema. */
export function initTheme() {
  applyResolvedTheme(useThemeStore.getState().resolved);
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  window.matchMedia(LIGHT_QUERY).addEventListener?.('change', () => useThemeStore.getState().syncWithSystem());
}
