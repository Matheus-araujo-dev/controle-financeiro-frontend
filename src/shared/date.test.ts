import { addDaysIso, formatDateBR, formatMonthYearBR, monthRangeIso, toMonthInputValue, todayIso } from './date';

describe('formatDateBR', () => {
  it('formats yyyy-mm-dd values as pt-BR dates', () => {
    expect(formatDateBR('2026-04-07')).toBe('07/04/2026');
    expect(formatDateBR('2026-01-31')).toBe('31/01/2026');
  });

  it('returns a dash for empty values', () => {
    expect(formatDateBR('')).toBe('-');
    expect(formatDateBR(null)).toBe('-');
    expect(formatDateBR(undefined)).toBe('-');
  });

  it('returns the original string for non-parseable values', () => {
    expect(formatDateBR('nao-e-data')).toBe('nao-e-data');
  });

  it('parses ISO datetime string via Date constructor', () => {
    const result = formatDateBR('2026-07-15T10:00:00Z');
    expect(result).toMatch(/\d{2}\/\d{2}\/2026/);
  });
});

describe('formatMonthYearBR', () => {
  it('formats month references for recurrence screens', () => {
    expect(formatMonthYearBR('2026-06')).toBe('06/2026');
    expect(formatMonthYearBR('2026-06-08')).toBe('06/2026');
  });

  it('returns a dash for empty values', () => {
    expect(formatMonthYearBR('')).toBe('-');
    expect(formatMonthYearBR(null)).toBe('-');
    expect(formatMonthYearBR(undefined)).toBe('-');
  });

  it('returns the original string for unknown format', () => {
    expect(formatMonthYearBR('07/2026')).toBe('07/2026');
  });

  it('pads single-digit month with zero', () => {
    expect(formatMonthYearBR('2026-01')).toBe('01/2026');
  });
});

describe('toMonthInputValue', () => {
  it('converts date formats correctly', () => {
    expect(toMonthInputValue('2026-06-08')).toBe('2026-06');
    expect(toMonthInputValue('2026-06')).toBe('2026-06');
  });

  it('returns empty for empty / null / undefined', () => {
    expect(toMonthInputValue('')).toBe('');
    expect(toMonthInputValue(null)).toBe('');
    expect(toMonthInputValue(undefined)).toBe('');
  });

  it('returns empty for unknown format', () => {
    expect(toMonthInputValue('07/2026')).toBe('');
  });
});

describe('datas no fuso de Brasília (BUG-01)', () => {
  it('todayIso usa o dia de America/Sao_Paulo, não o de UTC', () => {
    // 21h30 em Brasília do dia 30 = 00h30 UTC do dia 31.
    expect(todayIso(new Date('2026-04-01T00:30:00Z'))).toBe('2026-03-31');
    expect(todayIso(new Date('2026-03-31T02:59:00Z'))).toBe('2026-03-30');
    expect(todayIso(new Date('2026-03-31T03:00:00Z'))).toBe('2026-03-31');
    expect(todayIso(new Date('2026-12-31T23:59:00Z'))).toBe('2026-12-31');
  });

  it('todayIso sem argumento usa o relógio atual', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-07-31T23:45:00Z'));
      expect(todayIso()).toBe('2026-07-31');
      vi.setSystemTime(new Date('2026-08-01T02:45:00Z'));
      expect(todayIso()).toBe('2026-07-31');
    } finally {
      vi.useRealTimers();
    }
  });

  it('addDaysIso soma dias sobre a data pura, atravessando meses e anos', () => {
    expect(addDaysIso('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDaysIso('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('monthRangeIso devolve primeiro e último dia do mês (com deslocamento)', () => {
    expect(monthRangeIso('2026-02-15')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(monthRangeIso('2026-01-10', -1)).toEqual({ start: '2025-12-01', end: '2025-12-31' });
    expect(monthRangeIso('2028-02-01')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(monthRangeIso('2026-12-31', 1)).toEqual({ start: '2027-01-01', end: '2027-01-31' });
  });
});

describe('formatDateBR com datetime ISO (CC-04)', () => {
  it('exibe o dia gravado, sem deslocar pelo fuso', () => {
    expect(formatDateBR('2026-03-10T00:00:00Z')).toBe('10/03/2026');
    expect(formatDateBR('2026-03-10T23:30:00-03:00')).toBe('10/03/2026');
  });
});

describe('mês corrente e intervalo do mês (R2-FE-25)', () => {
  it('usa o fuso de Brasília, não o do aparelho nem UTC', async () => {
    const { currentMonthIso } = await import('./date');
    // 01/03 01:30 UTC ainda é 28/02 22:30 em Brasília.
    expect(currentMonthIso(new Date('2026-03-01T01:30:00Z'))).toBe('2026-02');
    expect(currentMonthIso(new Date('2026-03-01T03:30:00Z'))).toBe('2026-03');
  });

  it('devolve primeiro e último dia, inclusive em ano bissexto', async () => {
    const { monthRange, currentMonthIso } = await import('./date');
    expect(monthRange('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(monthRange('abc').start).toBe(`${currentMonthIso()}-01`);
    expect(monthRange(undefined).start).toBe(`${currentMonthIso()}-01`);
  });
});
