import type { QueryClient } from '@tanstack/react-query';

/**
 * Consultas que mudam quando itens de uma fatura são confirmados (contas criadas ou
 * vinculadas, valores ajustados, reembolsos e recorrências gerados): faturas, contas a pagar
 * e a receber, painel, extrato de movimentações, agenda, orçamento, recorrências e pendências.
 */
export const CONSULTAS_AFETADAS_PELA_FATURA = [
  'faturas',
  'contas-pagar',
  'contas-receber',
  'dashboard',
  'movimentacoes',
  'agenda',
  'orcamento',
  'recorrencias',
  'relatorios',
  'product-pendencias',
  'primeiros-passos'
] as const;

/** Depois de confirmar itens da fatura: as outras telas voltam a buscar os dados. */
export function invalidarAposConfirmacaoDeFatura(queryClient: QueryClient) {
  for (const chave of CONSULTAS_AFETADAS_PELA_FATURA) void queryClient.invalidateQueries({ queryKey: [chave] });
}
