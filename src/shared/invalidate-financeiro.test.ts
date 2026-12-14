import { QueryClient } from '@tanstack/react-query';
import { FINANCEIRO_QUERY_ROOTS, invalidateFinanceiro } from './invalidate-financeiro';

describe('invalidateFinanceiro (R2-FE-02)', () => {
  it('marca como vencidas as consultas financeiras e deixa as demais', async () => {
    const client = new QueryClient();
    for (const root of [...FINANCEIRO_QUERY_ROOTS, 'pessoas']) {
      await client.prefetchQuery({ queryKey: [root, 'list'], queryFn: () => root, staleTime: Infinity });
    }
    invalidateFinanceiro(client);
    for (const root of FINANCEIRO_QUERY_ROOTS) {
      expect(client.getQueryState([root, 'list'])?.isInvalidated).toBe(true);
    }
    expect(client.getQueryState(['pessoas', 'list'])?.isInvalidated).toBe(false);
    expect(FINANCEIRO_QUERY_ROOTS).toEqual(expect.arrayContaining(['dashboard', 'movimentacoes', 'agenda', 'faturas', 'compras-planejadas']));
  });

  it('sem cliente não faz nada', () => {
    expect(() => invalidateFinanceiro(undefined)).not.toThrow();
  });
});
