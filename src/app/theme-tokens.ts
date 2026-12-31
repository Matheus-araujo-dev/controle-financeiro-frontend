import { theme, type ThemeConfig } from 'antd';
import type { ResolvedTheme } from '../store/theme-store';

/**
 * Cores do tema usadas pelo antd. O antd calcula tons derivados (hover, borda ativa...) e
 * precisa de valores literais, então eles ficam aqui — espelho exato de `styles/theme.css`
 * (o teste `theme-tokens.test.ts` falha se divergirem). Componentes próprios usam as
 * classes/variáveis do Tailwind, nunca estes literais.
 */
export const THEME_TOKENS = {
  dark: {
    primary: '#e8b923',
    secondary: '#f5dc8c',
    'primary-container': '#c99a12',
    surface: '#0f0f0f',
    'surface-container-low': '#141414',
    'surface-container': '#1b1b1b',
    'surface-container-high': '#232323',
    'on-surface': '#eaeaea',
    'on-surface-variant': '#9e9e9e',
    outline: '#717171',
    error: '#f0857f',
    success: '#40d899',
    warning: '#ffd966',
    info: '#c4c4c4',
  },
  light: {
    primary: '#856400',
    secondary: '#5c4700',
    'primary-container': '#916e00',
    surface: '#f5f5f5',
    'surface-container-low': '#fafafa',
    'surface-container': '#ffffff',
    'surface-container-high': '#f0f0f0',
    'on-surface': '#181818',
    'on-surface-variant': '#595959',
    outline: '#848484',
    error: '#c2362f',
    success: '#047857',
    warning: '#7a5200',
    info: '#4a4a4a',
  },
} as const satisfies Record<ResolvedTheme, Record<string, string>>;

function alpha(hex: string, opacity: number) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

export function buildAntdTheme(mode: ResolvedTheme): ThemeConfig {
  const t = THEME_TOKENS[mode];
  const ink = t['on-surface'];
  return {
    algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: t.primary,
      colorInfo: t.info,
      colorSuccess: t.success,
      colorWarning: t.warning,
      colorError: t.error,
      colorLink: t.primary,
      colorLinkHover: t.secondary,
      colorLinkActive: t['primary-container'],
      colorTextBase: ink,
      colorTextDescription: t['on-surface-variant'],
      colorBgBase: t.surface,
      colorBgContainer: t['surface-container'],
      colorBgElevated: t['surface-container-high'],
      colorBorder: alpha(ink, 0.12),
      colorBorderSecondary: alpha(ink, 0.07),
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      fontFamilyCode: "'Inter', 'Segoe UI', sans-serif",
      borderRadius: 12,
      borderRadiusLG: 14,
      borderRadiusSM: 9,
      wireframe: false,
    },
    components: {
      Layout: {
        bodyBg: 'transparent',
        headerBg: 'transparent',
        siderBg: t.surface,
        triggerBg: t['surface-container-low'],
        triggerColor: ink,
      },
      Menu: {
        darkItemBg: 'transparent',
        itemBg: 'transparent',
        itemColor: t['on-surface-variant'],
        itemHoverColor: ink,
        itemSelectedColor: t.primary,
        itemSelectedBg: alpha(t.primary, 0.1),
        itemActiveBg: alpha(t.primary, 0.1),
        groupTitleColor: t.outline,
      },
      Card: {
        colorBgContainer: t['surface-container'],
        colorBorderSecondary: alpha(ink, 0.07),
      },
      Button: {
        borderRadius: 12,
        controlHeight: 40,
        controlHeightLG: 44,
        defaultBg: t['surface-container'],
        defaultBorderColor: alpha(ink, 0.12),
        defaultColor: ink,
        primaryShadow: 'none',
      },
      Input: {
        activeBg: t['surface-container-high'],
        hoverBg: t['surface-container-high'],
        activeBorderColor: alpha(t.primary, 0.45),
      },
      InputNumber: {
        activeBg: t['surface-container-high'],
        hoverBg: t['surface-container-high'],
        activeBorderColor: alpha(t.primary, 0.45),
      },
      Select: {
        optionSelectedBg: alpha(t.primary, 0.12),
        activeBorderColor: alpha(t.primary, 0.45),
        selectorBg: t['surface-container'],
      },
      Table: {
        headerBg: t['surface-container-high'],
        headerColor: t['on-surface-variant'],
        rowHoverBg: t['surface-container-high'],
        colorFillAlter: t['surface-container-low'],
        borderColor: alpha(ink, 0.07),
      },
      Tag: {
        defaultBg: t['surface-container-high'],
        defaultColor: ink,
      },
      Breadcrumb: {
        itemColor: t.outline,
        lastItemColor: ink,
        linkColor: t['on-surface-variant'],
        separatorColor: t.outline,
      },
    },
  };
}
