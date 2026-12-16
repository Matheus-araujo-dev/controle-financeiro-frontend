import { formatDayHeader, formatShortDay, groupByDay } from './mobile-day-groups';

describe('agrupamento por dia (celular)', () => {
  const hoje = new Date(2026, 11, 16);

  it('formata o cabeçalho em pt-BR e mostra o ano só quando difere', () => {
    expect(formatDayHeader('2026-12-18', hoje)).toBe('SEX, 18 DEZ');
    expect(formatDayHeader('2026-12-20T00:00:00', hoje)).toBe('DOM, 20 DEZ');
    expect(formatDayHeader('2027-01-04', hoje)).toBe('SEG, 04 JAN 2027');
    expect(formatShortDay('2026-03-05')).toBe('05 mar');
    expect(formatShortDay(null)).toBeNull();
  });

  it('agrupa dias consecutivos preservando a ordem recebida', () => {
    const rows = [
      { id: 'a', d: '2026-12-18' },
      { id: 'b', d: '2026-12-18T10:00:00' },
      { id: 'c', d: '2026-12-20' },
      { id: 'd', d: null }
    ];
    const groups = groupByDay(rows, (r) => r.d, hoje);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id).join('')])).toEqual([
      ['SEX, 18 DEZ', 'ab'],
      ['DOM, 20 DEZ', 'c'],
      ['SEM DATA', 'd']
    ]);
  });
});
