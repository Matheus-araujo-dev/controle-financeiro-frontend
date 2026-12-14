export function formatDateBR(value: string | null | undefined) {
  if (!value) {
    return '-';
  }

  // Datetime ISO ("2026-03-10T00:00:00Z") exibe o dia gravado, sem converter fuso (CC-04).
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);

  if (isoDateMatch) {
    const [, year, month, day] = isoDateMatch;
    return `${day}/${month}/${year}`;
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return parsedDate.toLocaleDateString('pt-BR');
}

export function formatMonthYearBR(value: string | null | undefined) {
  if (!value) {
    return '-';
  }

  const isoMonthMatch = /^(\d{4})-(\d{2})$/.exec(value);

  if (isoMonthMatch) {
    const [, year, month] = isoMonthMatch;
    return `${month}/${year}`;
  }

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (isoDateMatch) {
    const [, year, month] = isoDateMatch;
    return `${month}/${year}`;
  }

  return value;
}

export function formatDateTimeBR(value: string | null | undefined) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function toMonthInputValue(value: string | null | undefined) {
  if (!value) {
    return '';
  }

  const isoMonthMatch = /^(\d{4})-(\d{2})$/.exec(value);

  if (isoMonthMatch) {
    return value;
  }

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (isoDateMatch) {
    const [, year, month] = isoDateMatch;
    return `${year}-${month}`;
  }

  return '';
}

/** Fuso de referência do produto (o backend também calcula "hoje" em Brasília). */
export const APP_TIME_ZONE = 'America/Sao_Paulo';

const isoDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

/**
 * Data de "hoje" (yyyy-mm-dd) no fuso de Brasília. Nunca use
 * `new Date().toISOString()` para isso: em UTC, depois das 21h já é amanhã.
 */
export function todayIso(now: Date = new Date()): string {
  const parts = isoDayFormatter.formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function parseIsoDay(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) throw new Error(`Data inválida: ${iso}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function formatUtcDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Soma (ou subtrai) dias a uma data pura yyyy-mm-dd, sem depender de fuso. */
export function addDaysIso(iso: string, days: number): string {
  const { year, month, day } = parseIsoDay(iso);
  return formatUtcDay(new Date(Date.UTC(year, month - 1, day + days)));
}

/** Primeiro e último dia do mês de `iso`, deslocado `monthOffset` meses. */
export function monthRangeIso(iso: string, monthOffset = 0): { start: string; end: string } {
  const { year, month } = parseIsoDay(iso);
  return {
    start: formatUtcDay(new Date(Date.UTC(year, month - 1 + monthOffset, 1))),
    end: formatUtcDay(new Date(Date.UTC(year, month + monthOffset, 0)))
  };
}

/** Mês corrente (yyyy-mm) no fuso de Brasília — mesma referência de `todayIso()` (R2-FE-25). */
export function currentMonthIso(now: Date = new Date()): string {
  return todayIso(now).slice(0, 7);
}

/** Primeiro e último dia (yyyy-mm-dd) de um mês yyyy-mm; mês inválido cai no mês corrente. */
export function monthRange(month: string | null | undefined): { start: string; end: string } {
  const valid = typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  return monthRangeIso(`${valid ? month : currentMonthIso()}-01`);
}
