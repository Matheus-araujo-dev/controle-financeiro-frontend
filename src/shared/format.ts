/** Formatação de textos e números exibidos (UX-W-27): um lugar só, sempre em pt-BR. */

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** `157` → `157,0%`. O valor já é o percentual (não a fração). */
export function formatPercent(value: number | null | undefined, fractionDigits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('pt-BR', { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits })}%`;
}

/** Variação com sinal: `+1,50%`, `-2,00%`, `0,00%`. */
export function formatSignedPercent(value: number | null | undefined, fractionDigits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const formatted = formatPercent(Math.abs(value), fractionDigits);
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

const compactCurrency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1
});

/** Eixos de gráfico (UX-W-10): `850` → `R$ 850`, `12500` → `R$ 12,5 mil`, `2e6` → `R$ 2 mi`. */
export function formatCompactCurrency(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return compactCurrency.format(value).replace(/\u00a0/g, ' ');
}
