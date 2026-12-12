// Prévia das parcelas de uma compra no cartão (a regra oficial é a do backend).

function createSafeDate(year: number, month: number, day: number) {
  return new Date(year, month - 1, Math.min(day, new Date(year, month, 0).getDate()));
}

function toIsoDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function distribuirParcelas(valorTotal: number, quantidadeParcelas: number) {
  if (quantidadeParcelas < 1) return [];
  const totalEmCentavos = Math.round(valorTotal * 100);
  const baseEmCentavos = Math.floor(totalEmCentavos / quantidadeParcelas);
  const restanteEmCentavos = totalEmCentavos % quantidadeParcelas;
  return Array.from({ length: quantidadeParcelas }, (_, index) => {
    const centavos = baseEmCentavos + (index === quantidadeParcelas - 1 ? restanteEmCentavos : 0);
    return centavos / 100;
  });
}

/**
 * Competência e vencimento da fatura de cada parcela. A 1ª parcela cai na fatura da data
 * da compra (ou na seguinte, se a compra for depois do fechamento); as demais somam meses
 * à competência — nunca à data da compra, que estoura o mês em compras no dia 29–31 (BUG-46).
 */
export function calcularCompetenciaFatura(dataCompra: string, diaFechamento: number, diaVencimento: number, parcelaIndex = 0) {
  const [year, month, day] = dataCompra.split('-').map(Number);
  if (!year || !month || !day) return null;
  const primeiraCompetencia = year * 12 + (month - 1) + (day > diaFechamento ? 1 : 0);
  const indice = primeiraCompetencia + parcelaIndex;
  const competenciaYear = Math.floor(indice / 12);
  const competenciaMonth = (indice % 12) + 1;

  const fechamento = createSafeDate(competenciaYear, competenciaMonth, diaFechamento);
  let vencimento = createSafeDate(competenciaYear, competenciaMonth, diaVencimento);
  if (vencimento <= fechamento) {
    const nextMonth = new Date(competenciaYear, competenciaMonth, 1);
    vencimento = createSafeDate(nextMonth.getFullYear(), nextMonth.getMonth() + 1, diaVencimento);
  }
  return {
    competencia: `${competenciaYear}-${String(competenciaMonth).padStart(2, '0')}`,
    vencimento: toIsoDate(vencimento)
  };
}
