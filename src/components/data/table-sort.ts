import type { AppTableSort } from './AppDataTable';

/** Converte `sortBy`/`sortDirection` dos filtros de listagem na prop `sort` da tabela (R2-FE-04). */
export function toTableSort(sortBy?: string | null, sortDirection?: string | null): AppTableSort {
  const direction = sortDirection?.toLowerCase();
  const order = direction === 'asc' ? 'ascend' : direction === 'desc' ? 'descend' : undefined;
  return sortBy && order ? { field: sortBy, order } : {};
}
