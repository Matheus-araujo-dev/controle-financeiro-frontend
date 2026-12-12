import { ajustarRateiosAoLiquido, buildPropagatedValues } from './propagation';
import type { FinanceiroFormValues } from '../module-config';

const base = {
  valorOriginal: 100,
  valorDesconto: 0,
  valorJuros: 0,
  valorMulta: 0,
  descricao: 'Reembolso',
  dataVencimento: '2026-04-20',
  rateios: [{ contaGerencialId: 'cg1', valor: 100 }],
  responsaveisValores: [60, 40]
} as unknown as FinanceiroFormValues;

describe('propagação para a conta vinculada (BUG-02)', () => {
  it('com um rateio, ele passa a valer o novo líquido', () => {
    const result = buildPropagatedValues(base, {
      descricao: 'Reembolso',
      dataVencimento: '2026-04-20',
      valorOriginal: 120,
      valorDesconto: 0,
      valorJuros: 0,
      valorMulta: 0
    });
    expect(result.valorOriginal).toBe(120);
    expect(result.rateios).toEqual([{ contaGerencialId: 'cg1', valor: 120 }]);
    expect(result.responsaveisValores).toEqual([]);
  });

  it('com vários rateios, mantém a proporção e fecha em centavos', () => {
    const rateios = [
      { contaGerencialId: 'a', valor: 50 },
      { contaGerencialId: 'b', valor: 30 },
      { contaGerencialId: 'c', valor: 20 }
    ];
    expect(ajustarRateiosAoLiquido(rateios, 100.01).map((r) => r.valor)).toEqual([50.01, 30, 20]);
    const tercos = ajustarRateiosAoLiquido(
      [{ contaGerencialId: 'a', valor: 1 }, { contaGerencialId: 'b', valor: 1 }, { contaGerencialId: 'c', valor: 1 }],
      100
    );
    expect(tercos.map((r) => r.valor)).toEqual([33.33, 33.33, 33.34]);
  });
});
