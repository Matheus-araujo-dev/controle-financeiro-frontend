import { detectPeriodPreset, periodFromPreset, resolvePeriodFilters, selectedPeriodPreset } from './period-presets';

describe('presets de período (BUG-15)', () => {
  const hoje = '2026-03-31';

  it('calcula os intervalos relativos a partir de hoje', () => {
    expect(periodFromPreset('hoje', hoje)).toEqual({ dataInicial: hoje, dataFinal: hoje });
    expect(periodFromPreset('proximos7', hoje)).toEqual({ dataInicial: hoje, dataFinal: '2026-04-07' });
    expect(periodFromPreset('esteMes', hoje)).toEqual({ dataInicial: '2026-03-01', dataFinal: '2026-03-31' });
    expect(periodFromPreset('mesAnterior', hoje)).toEqual({ dataInicial: '2026-02-01', dataFinal: '2026-02-28' });
    expect(periodFromPreset('vencidos', hoje)).toEqual({ dataInicial: undefined, dataFinal: hoje });
  });

  it('"Personalizado" escolhido continua personalizado mesmo com início = fim = hoje', () => {
    expect(selectedPeriodPreset({ periodoPreset: 'personalizado', dataInicial: hoje, dataFinal: hoje }, hoje)).toBe('personalizado');
    // Sem preset salvo (filtros antigos), infere pelas datas.
    expect(selectedPeriodPreset({ dataInicial: hoje, dataFinal: hoje }, hoje)).toBe('hoje');
    expect(detectPeriodPreset('2026-01-02', '2026-01-09', hoje)).toBe('personalizado');
  });

  it('preset relativo salvo é recalculado no dia em que a lista é aberta', () => {
    const salvo = { periodoPreset: 'hoje', dataInicial: '2020-01-01', dataFinal: '2020-01-01', page: 2 };
    expect(resolvePeriodFilters(salvo, hoje)).toEqual({ dataInicial: hoje, dataFinal: hoje, page: 2 });
  });

  it('personalizado mantém as datas digitadas e nunca envia periodoPreset à API', () => {
    const filtros = { periodoPreset: 'personalizado', dataInicial: '2026-01-02', dataFinal: '2026-01-09' };
    expect(resolvePeriodFilters(filtros, hoje)).toEqual({ dataInicial: '2026-01-02', dataFinal: '2026-01-09' });
    expect(resolvePeriodFilters({ dataInicial: undefined, dataFinal: undefined }, hoje)).toEqual({ dataInicial: undefined, dataFinal: undefined });
  });
});
