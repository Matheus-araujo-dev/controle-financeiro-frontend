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
    primary: '#2bf58e',
    secondary: '#6ee7b7',
    'primary-container': '#0dc975',
    surface: '#0d0f11',
    'surface-container-low': '#121417',
    'surface-container': '#181b1f',
    'surface-container-high': '#1f2329',
    'on-surface': '#e8eae9',
    'on-surface-variant': '#98a09d',
    outline: '#6b736f',
    error: '#f0857f',
    success: '#2bf58e',
    warning: '#f5b454',
    info: '#6cb6ff',
  },
  light: {
    primary: '#047857',
    secondary: '#0f766e',
    'primary-container': '#059669',
    surface: '#f3f5f4',
    'surface-container-low': '#f8faf9',
    'surface-container': '#ffffff',
    'surface-container-high': '#eef1ef',
    'on-surface': '#15191c',
    'on-surface-variant': '#535b58',
    outline: '#7d8682',
    error: '#c2362f',
    success: '#047857',
    warning: '#a15c07',
    info: '#1d63c4',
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
