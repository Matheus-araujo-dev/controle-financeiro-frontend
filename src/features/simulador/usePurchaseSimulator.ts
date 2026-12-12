import { useMemo } from 'react';

export interface SimulationInput {
  valor: number;
  parcelas: number;
  taxaJuros: number;
  saldoAtual: number;
  receitaMensal: number;
  despesaMensal: number;
}

export interface SimulationScenario {
  label: string;
  parcelas: number;
  valorParcela: number;
  valorTotal: number;
  custoJuros: number;
  impactoMensal: number;
  percentualRenda: number;
  /** Meses de sobra mensal para repor o saldo gasto à vista; `null` quando não se aplica (parcelado). */
  mesesParaRecuperar: number | null;
  comprometimentoAposCompra: number;
}

export interface SimulationResult {
  aVista: SimulationScenario;
  parcelado: SimulationScenario;
  economia: number;
  saldoAposCompraAVista: number;
  recomendacao: 'a_vista' | 'parcelado' | 'nenhuma';
  alertas: string[];
}

export function calcularParcela(valor: number, parcelas: number, taxaMensal: number): number {
  if (taxaMensal === 0) return valor / parcelas;
  const fator = Math.pow(1 + taxaMensal, parcelas);
  return (valor * taxaMensal * fator) / (fator - 1);
}

export function simular(input: SimulationInput): SimulationResult {
  const { valor, parcelas, taxaJuros, saldoAtual, receitaMensal, despesaMensal } = input;
  const taxaMensal = taxaJuros / 100;
  const disponivel = receitaMensal - despesaMensal;

  const valorParcelaComJuros = calcularParcela(valor, parcelas, taxaMensal);
  const totalParcelado = valorParcelaComJuros * parcelas;
  const custoJuros = totalParcelado - valor;

  const aVista: SimulationScenario = {
    label: 'À vista',
    parcelas: 1,
    valorParcela: valor,
    valorTotal: valor,
    custoJuros: 0,
    impactoMensal: valor,
    percentualRenda: receitaMensal > 0 ? (valor / receitaMensal) * 100 : 0,
    mesesParaRecuperar: disponivel > 0 ? Math.ceil(valor / disponivel) : Infinity,
    // À vista sai do saldo, não da renda do mês: o comprometimento mensal não muda.
    comprometimentoAposCompra: receitaMensal > 0 ? (despesaMensal / receitaMensal) * 100 : 0,
  };

  const parcelado: SimulationScenario = {
    label: `${parcelas}x`,
    parcelas,
    valorParcela: valorParcelaComJuros,
    valorTotal: totalParcelado,
    custoJuros,
    impactoMensal: valorParcelaComJuros,
    percentualRenda: receitaMensal > 0 ? (valorParcelaComJuros / receitaMensal) * 100 : 0,
    mesesParaRecuperar: null,
    comprometimentoAposCompra: receitaMensal > 0 ? ((despesaMensal + valorParcelaComJuros) / receitaMensal) * 100 : 0,
  };

  const saldoAposCompraAVista = saldoAtual - valor;
  const aVistaViavel = saldoAposCompraAVista >= 0;
  // Reserva mínima: um mês de despesas deve continuar no saldo após pagar à vista.
  const reservaComprometida = saldoAposCompraAVista < despesaMensal;
  const parceladoViavel = parcelado.comprometimentoAposCompra <= 70;

  const alertas: string[] = [];

  if (receitaMensal <= 0) {
    alertas.push('Dados de receita insuficientes para recomendar a compra.');
  }

  if (aVista.impactoMensal > saldoAtual) {
    alertas.push('O valor à vista supera o saldo atual.');
  }

  if (aVistaViavel && reservaComprometida) {
    alertas.push('Pagar à vista deixa no saldo menos que um mês de despesas.');
  }

  if (parcelado.comprometimentoAposCompra > 70) {
    alertas.push('O comprometimento mensal ultrapassa 70% da receita.');
  }

  if (parcelado.percentualRenda > 30) {
    alertas.push('A parcela compromete mais de 30% da receita mensal.');
  }

  if (custoJuros > valor * 0.2) {
    alertas.push('Os juros somam mais de 20% do valor original.');
  }

  let recomendacao: 'a_vista' | 'parcelado' | 'nenhuma' = 'nenhuma';
  if (receitaMensal <= 0) {
    recomendacao = 'nenhuma';
  } else if (aVistaViavel && !reservaComprometida) {
    // Saldo cobre a compra e preserva a reserva: parcelar só adicionaria juros.
    recomendacao = 'a_vista';
  } else if (parceladoViavel) {
    recomendacao = 'parcelado';
  } else if (aVistaViavel) {
    recomendacao = 'a_vista';
  }

  return { aVista, parcelado, economia: custoJuros, saldoAposCompraAVista, recomendacao, alertas };
}

export function usePurchaseSimulator(input: SimulationInput | null) {
  return useMemo(() => {
    if (!input || input.valor <= 0 || input.parcelas < 2) return null;
    return simular(input);
  }, [input]);
}
