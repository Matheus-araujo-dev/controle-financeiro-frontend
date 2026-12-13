import { anomaliesSummary, cashPulseSummary } from './dashboard-summaries';

describe('resumos das seções recolhidas do dashboard (UX-W-27)', () => {
  it('Cash Pulse no singular e no plural', () => {
    expect(cashPulseSummary(0, 0)).toBeUndefined();
    expect(cashPulseSummary(30, 0)).toBe('Saudável');
    expect(cashPulseSummary(30, 1)).toBe('1 dia crítico');
    expect(cashPulseSummary(30, 3)).toBe('3 dias críticos');
  });

  it('alertas de cobrança sem "sinal(is)"', () => {
    expect(anomaliesSummary(undefined)).toBeUndefined();
    expect(anomaliesSummary(0)).toBe('Nenhum sinal');
    expect(anomaliesSummary(1)).toBe('1 sinal');
    expect(anomaliesSummary(4)).toBe('4 sinais');
  });
});
