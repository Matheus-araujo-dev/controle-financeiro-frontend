import type { CSSProperties } from 'react';

/**
 * Cores dos gráficos por variável CSS (UX-W-10): acompanham o tema claro/escuro e o
 * `@media print` de `theme.css` troca eixos e grade por tons legíveis no papel.
 */
export const CHART_COLORS = {
  receitas: 'var(--color-primary)',
  despesas: 'var(--color-error)',
  saldo: 'var(--color-info)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)'
} as const;

export const chartAxisTick = { fill: CHART_COLORS.axis, fontSize: 11 };

export const chartTooltipStyle: CSSProperties = {
  backgroundColor: 'var(--color-surface-container-high)',
  border: '1px solid var(--color-outline-variant)',
  borderRadius: 12,
  color: 'var(--color-on-surface)'
};

export const chartTooltipLabelStyle: CSSProperties = { color: 'var(--color-on-surface)', fontWeight: 'bold' };
