import type { FormaPagamentoTipo } from '../../types/cadastros';

/**
 * Regra única de "é cartão" (gera fatura) para a forma de pagamento, usada pelo formulário
 * completo e pelo cadastro rápido.
 *
 * Débito é tratado como cartão por decisão do dono do produto (BUG-26). Como o backend gera
 * fatura para toda forma com `ehCartao = true`, lançamentos em débito entram na fatura do cartão
 * escolhido. Se essa decisão mudar, a alteração é aqui e na regra de fatura do backend.
 */
export function isCartaoTipo(tipo: FormaPagamentoTipo): boolean {
  return tipo === 'Credito' || tipo === 'Debito';
}
