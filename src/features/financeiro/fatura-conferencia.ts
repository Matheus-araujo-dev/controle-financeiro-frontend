import { formatCurrencyBRL } from '../../shared/currency';

type ValoresFatura = {
  valorTotal: number;
  valorConferido?: number;
  valorDocumento?: number | null;
};

export type ConferenciaFatura = {
  /** Total lido do documento importado (o valor da fatura). */
  documento: number;
  /** Soma dos lançamentos já feitos na fatura. */
  conferido: number;
  /** Quanto falta lançar (positivo) ou sobra (negativo) em relação ao documento. */
  diferenca: number;
};

/**
 * Conferência entre o total do documento importado e a soma dos lançamentos. Só existe quando a fatura
 * tem total do documento e os dois valores são diferentes (com centavos de tolerância de arredondamento).
 */
export function conferenciaFatura(fatura: ValoresFatura): ConferenciaFatura | null {
  if (fatura.valorDocumento == null || fatura.valorConferido == null) return null;
  const diferenca = Math.round((fatura.valorDocumento - fatura.valorConferido) * 100) / 100;
  if (diferenca === 0) return null;
  return { documento: fatura.valorDocumento, conferido: fatura.valorConferido, diferenca };
}

/** Texto curto: "conferido R$ 1.200,00 de R$ 4.000,00". */
export function textoConferencia(conferencia: ConferenciaFatura): string {
  return `conferido ${formatCurrencyBRL(conferencia.conferido)} de ${formatCurrencyBRL(conferencia.documento)}`;
}
