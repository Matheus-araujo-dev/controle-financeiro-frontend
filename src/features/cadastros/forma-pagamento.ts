import type { FormaPagamentoTipo } from '../../types/cadastros';

/**
 * Regra única de "é cartão" (gera fatura) para a forma de pagamento, usada pelo formulário
 * completo e pelo cadastro rápido. Débito segue como cartão para não mudar o comportamento
 * das formas já cadastradas; tirá-lo daqui é decisão de produto (o backend gera fatura para
 * toda forma com ehCartao = true).
 */
export function isCartaoTipo(tipo: FormaPagamentoTipo): boolean {
  return tipo === 'Credito' || tipo === 'Debito';
}
