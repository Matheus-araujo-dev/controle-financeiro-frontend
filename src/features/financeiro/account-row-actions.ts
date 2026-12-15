import type { CodigoPagamentoInfo } from '../../components/pagamento/PagamentoBloco';
import type { ParticipanteConta, StatusContaCodigo } from '../../types/financeiro';

/** Linha da lista de contas a pagar ou a receber (campos comuns aos dois resumos). */
export type FinancialRecord = {
  id: string;
  numeroDocumento?: string | null;
  descricao?: string | null;
  recebedorNome?: string | null;
  pagadorNome?: string | null;
  recebedorId?: string | null;
  pagadorId?: string | null;
  /** Conta única: cotas de cada participante. */
  participantes?: ParticipanteConta[] | null;

  dataVencimento?: string | null;
  /** Só conta a pagar: código próprio e efetivo (com fallback da chave Pix do recebedor). */
  pagamento?: CodigoPagamentoInfo | null;
  statusCodigo?: StatusContaCodigo;
  statusNome?: string | null;
  valorLiquido?: number;
  valorPago?: number | null;
  formaPagamentoNome?: string | null;
  formaPagamentoId?: string | null;
  numeroParcela?: number;
  quantidadeParcelas?: number;
  ehRecorrente?: boolean;
  contaVinculadaId?: string | null;
  /** Cartão da compra (só contas a pagar). Na conta consolidada da fatura vem nulo. */
  cartaoId?: string | null;
  /** Conta consolidada da fatura: é o pagamento da fatura, não uma compra. */
  ehContaDaFatura?: boolean;
  faturaCartaoId?: string | null;
};

/**
 * O que a linha permite, a partir do contrato da lista (`cartaoId`, `ehContaDaFatura`): compra no
 * cartão não é liquidada direto (o servidor recusa) e aponta para a fatura; a conta consolidada da
 * fatura é paga como qualquer outra conta.
 */
export function resolveRowActions(record: FinancialRecord, isPagar: boolean) {
  const status = record.statusCodigo;
  const isLiquidated = status === 'LIQUIDADA';
  const isParcial = status === 'PARCIAL';
  const settled = isLiquidated || status === 'CANCELADA';
  const open = !settled && status !== 'EM_FATURA' && status !== 'FUTURO';
  const compraNoCartao = isPagar && Boolean(record.cartaoId) && !record.ehContaDaFatura;
  return {
    isLiquidated,
    isParcial,
    canEstornar: isLiquidated || isParcial,
    canLiquidate: open && !compraNoCartao,
    paidByInvoice: compraNoCartao && !settled,
    faturaPath: record.faturaCartaoId ? `/faturas/${record.faturaCartaoId}` : '/faturas'
  };
}
