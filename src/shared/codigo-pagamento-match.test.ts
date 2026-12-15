import { describe, expect, it } from 'vitest';
import { competenciaValida, correspondeAConta, sugerirCompetencia } from './codigo-pagamento-match';

describe('codigo-pagamento-match', () => {
  it('casa por valor e vencimento', () => {
    expect(correspondeAConta({ valor: 10, vencimento: '2026-01-10' }, { valor: 10, vencimento: '2026-01-10' })).toBe(true);
    expect(correspondeAConta({ valor: 10, vencimento: '2026-01-11' }, { valor: 10, vencimento: '2026-01-10' })).toBe(false);
    expect(correspondeAConta({ valor: 10 }, { valor: 10.01 })).toBe(false);
    expect(correspondeAConta({ valor: null }, { valor: 10 })).toBe(false);
  });

  it('sugere competência', () => {
    const itens = [
      { competencia: '2026-01', dataVencimento: '2026-01-10', valor: 10, codigo: 'x' },
      { competencia: '2026-02', dataVencimento: '2026-02-10', valor: 10, codigo: null }
    ];
    expect(sugerirCompetencia({ vencimento: '2026-02-10', valor: 10 }, itens)).toBe('2026-02');
    expect(sugerirCompetencia({ vencimento: '2026-05-10' }, itens)).toBe('2026-05');
    expect(sugerirCompetencia({ valor: 10 }, itens)).toBe('2026-02');
    expect(sugerirCompetencia({}, itens)).toBeNull();
  });

  it('valida competência', () => {
    expect(competenciaValida('2026-12')).toBe(true);
    expect(competenciaValida('2026-13')).toBe(false);
  });
});
