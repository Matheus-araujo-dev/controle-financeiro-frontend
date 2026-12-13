import { useCallback, useContext } from 'react';
import { QueryClientContext, type QueryClient } from '@tanstack/react-query';

/**
 * Raízes das consultas que mostram dados financeiros. Criar, editar, liquidar, estornar ou
 * cancelar um lançamento muda saldo, totais, agenda, faturas e pendências ao mesmo tempo
 * (R2-FE-02): invalidar só a lista de onde a ação partiu deixava as outras telas com o valor
 * antigo até o `staleTime` vencer.
 */
export const FINANCEIRO_QUERY_ROOTS = [
  'contas-pagar',
  'contas-receber',
  'movimentacoes',
  'dashboard',
  'saldo',
  'agenda',
  'faturas',
  'recorrencias',
  'orcamento',
  'relatorios',
  'historico',
  'product-pendencias',
  'primeiros-passos',
  'compras-planejadas'
] as const;

export function invalidateFinanceiro(queryClient: QueryClient | null | undefined): void {
  if (!queryClient) return;
  for (const root of FINANCEIRO_QUERY_ROOTS) {
    void queryClient.invalidateQueries({ queryKey: [root] });
  }
}

/** Fora de um `QueryClientProvider` (testes de unidade de formulário) vira um no-op. */
export function useInvalidateFinanceiro(): () => void {
  const queryClient = useContext(QueryClientContext);
  return useCallback(() => invalidateFinanceiro(queryClient), [queryClient]);
}
