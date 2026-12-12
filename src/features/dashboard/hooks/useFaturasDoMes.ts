import { useQuery } from '@tanstack/react-query';
import { financeiroApi } from '../../../services/http/financeiro-api';
import { loadAllPages } from '../../../shared/load-all-pages';

/**
 * Faturas de cartão de uma competência, compartilhadas pelos widgets do dashboard.
 * "Faturas em aberto" e "Faturas do mês" leem a mesma consulta (mesma queryKey),
 * então a troca de mês dispara uma única requisição de faturas.
 */
export function faturasDoMesQueryKey(competencia: string) {
  return ['faturas', 'dashboard-mes', competencia] as const;
}

export function useFaturasDoMes(competencia: string) {
  return useQuery({
    queryKey: faturasDoMesQueryKey(competencia),
    // Todas as páginas: com muitos cartões a lista não pode parar nas primeiras 50 (BUG-43).
    queryFn: () => loadAllPages((page) => financeiroApi.faturas.listar({ page, pageSize: 200, search: '', competencia })),
    staleTime: 5 * 60_000
  });
}
