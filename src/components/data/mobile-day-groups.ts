const DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/** "2026-12-20" (ou ISO com hora) → "DOM, 20 DEZ". Ano só aparece quando difere do atual. */
export function formatDayHeader(iso: string, hoje: Date = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return 'SEM DATA';
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(ano, mes - 1, dia);
  const base = `${DIAS[data.getDay()]}, ${String(dia).padStart(2, '0')} ${MESES[mes - 1]}`;
  return ano === hoje.getFullYear() ? base : `${base} ${ano}`;
}

/** "2026-12-20" → "20 dez" (data pequena dentro do card quando a lista não está agrupada). */
export function formatShortDay(iso?: string | null): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return null;
  return `${m[3]} ${MESES[Number(m[2]) - 1].toLowerCase()}`;
}

export type DayGroup<T> = { key: string; label: string; items: T[] };

/**
 * Agrupa por dia mantendo a ordem recebida (a ordenação da tabela manda): dias iguais em
 * sequência formam um grupo.
 */
export function groupByDay<T>(records: T[], getDate: (record: T) => string | null | undefined, hoje?: Date): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const record of records) {
    const raw = getDate(record);
    const key = /^\d{4}-\d{2}-\d{2}/.exec(raw ?? '')?.[0] ?? 'sem-data';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(record);
    else groups.push({ key, label: key === 'sem-data' ? 'SEM DATA' : formatDayHeader(key, hoje), items: [record] });
  }
  return groups;
}
