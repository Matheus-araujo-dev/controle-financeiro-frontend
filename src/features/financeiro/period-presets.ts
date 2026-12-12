import { addDaysIso, monthRangeIso, todayIso } from '../../shared/date';

export const periodPresetOptions = [
  { value: '', label: 'Todos' },
  { value: 'hoje', label: 'Hoje' },
  { value: 'proximos7', label: 'Próximos 7 dias' },
  { value: 'proximos30', label: 'Próximos 30 dias' },
  { value: 'esteMes', label: 'Este mês' },
  { value: 'mesAnterior', label: 'Mês anterior' },
  { value: 'vencidos', label: 'Vencidos' },
  { value: 'personalizado', label: 'Personalizado' }
];

type PeriodRange = { dataInicial: string | undefined; dataFinal: string | undefined };

/** Intervalo de vencimento de um preset, calculado a partir de `today` (data de Brasília). */
export function periodFromPreset(value: string, today: string = todayIso()): PeriodRange {
  if (value === 'hoje') {
    return { dataInicial: today, dataFinal: today };
  }

  if (value === 'proximos7' || value === 'proximos30') {
    const days = value === 'proximos7' ? 7 : 30;
    return { dataInicial: today, dataFinal: addDaysIso(today, days) };
  }

  if (value === 'esteMes' || value === 'mesAnterior') {
    const { start, end } = monthRangeIso(today, value === 'esteMes' ? 0 : -1);
    return { dataInicial: start, dataFinal: end };
  }

  if (value === 'vencidos') {
    return { dataInicial: undefined, dataFinal: today };
  }

  return { dataInicial: undefined, dataFinal: undefined };
}

/** Infere o preset pelas datas — só para filtros antigos, salvos antes de existir `periodoPreset`. */
export function detectPeriodPreset(dataInicial?: string, dataFinal?: string, today: string = todayIso()): string {
  if (!dataInicial && !dataFinal) return '';
  for (const opt of periodPresetOptions) {
    if (!opt.value || opt.value === 'personalizado') continue;
    const range = periodFromPreset(opt.value, today);
    if (range.dataInicial === dataInicial && range.dataFinal === dataFinal) return opt.value;
  }
  return 'personalizado';
}

type PeriodFilters = { periodoPreset?: string; dataInicial?: string; dataFinal?: string };

/** Preset exibido no select: o escolhido pelo usuário; sem ele, o inferido pelas datas. */
export function selectedPeriodPreset(filters: PeriodFilters, today: string = todayIso()): string {
  if (filters.periodoPreset !== undefined) return filters.periodoPreset;
  return detectPeriodPreset(filters.dataInicial, filters.dataFinal, today);
}

/**
 * Filtros enviados à API: presets relativos ("Hoje", "Este mês"...) são recalculados a partir de
 * hoje — assim não ficam congelados em datas absolutas no sessionStorage ou em visões salvas —
 * e `periodoPreset` (estado só da tela) não vai na query.
 */
export function resolvePeriodFilters<T extends PeriodFilters>(filters: T, today: string = todayIso()): Omit<T, 'periodoPreset'> {
  const { periodoPreset, ...rest } = filters;
  if (periodoPreset && periodoPreset !== 'personalizado') {
    return { ...rest, ...periodFromPreset(periodoPreset, today) };
  }
  return rest;
}
