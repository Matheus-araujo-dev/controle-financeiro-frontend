import { splitCurrencyEvenly, toCentavos } from '../../../shared/currency';
import { calculateValorLiquido, type FinanceiroFormValues } from '../module-config';
import type { PendingPropagation } from './useFinancialAccountForm';

type Rateio = FinanceiroFormValues['rateios'][number];

/**
 * Reajusta os rateios ao novo líquido: com um rateio, ele recebe o valor todo; com vários,
 * mantém a proporção de cada um (em centavos, resto no último) para a soma fechar exatamente.
 */
export function ajustarRateiosAoLiquido(rateios: Rateio[], novoLiquido: number): Rateio[] {
  if (rateios.length === 0) return rateios;
  if (rateios.length === 1) return [{ ...rateios[0], valor: novoLiquido }];

  const totalAntigo = rateios.reduce((soma, rateio) => soma + toCentavos(rateio.valor), 0);
  if (totalAntigo <= 0) {
    const partes = splitCurrencyEvenly(novoLiquido, rateios.length);
    return rateios.map((rateio, i) => ({ ...rateio, valor: partes[i] }));
  }

  const novoTotal = toCentavos(novoLiquido);
  let distribuido = 0;
  return rateios.map((rateio, i) => {
    const centavos = i === rateios.length - 1
      ? novoTotal - distribuido
      : Math.round((toCentavos(rateio.valor) * novoTotal) / totalAntigo);
    distribuido += centavos;
    return { ...rateio, valor: centavos / 100 };
  });
}

/**
 * Valores da conta vinculada com as alterações propagadas. Sem reajustar os rateios, a soma
 * antiga deixaria de fechar com o novo líquido e o backend recusaria a atualização (BUG-02).
 */
export function buildPropagatedValues(
  vinculadaValues: FinanceiroFormValues,
  applyValues: PendingPropagation['applyValues']
): FinanceiroFormValues {
  const merged: FinanceiroFormValues = { ...vinculadaValues, ...applyValues };
  const novoLiquido = calculateValorLiquido(merged);
  return {
    ...merged,
    rateios: ajustarRateiosAoLiquido(vinculadaValues.rateios, novoLiquido),
    // A divisão por pagador da vinculada era do valor antigo: o backend redivide igualmente.
    responsaveisValores: []
  };
}
