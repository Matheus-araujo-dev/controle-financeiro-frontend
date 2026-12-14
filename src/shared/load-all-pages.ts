type Paged<T> = { items: T[]; totalPages: number; totalItems: number };

/** Requisições simultâneas ao buscar as páginas 2..N (a 1ª informa quantas existem). */
export const PAGE_FETCH_CONCURRENCY = 4;

/**
 * Busca as páginas `from..to` com no máximo `limit` requisições ao mesmo tempo e devolve os
 * resultados na ordem das páginas. A primeira falha interrompe as demais.
 */
export async function fetchPageRange<T>(
  from: number,
  to: number,
  fetchPage: (page: number) => Promise<T>,
  limit = PAGE_FETCH_CONCURRENCY
): Promise<T[]> {
  const total = Math.max(0, to - from + 1);
  const results = new Array<T>(total);
  let next = 0;
  let failed = false;
  async function worker() {
    while (!failed && next < total) {
      const index = next++;
      try {
        results[index] = await fetchPage(from + index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), total) }, worker));
  return results;
}

/**
 * Busca todas as páginas de uma listagem (para totais e opções que não podem ficar
 * truncados). Preserva o `summary` da 1ª página e nunca devolve dados parciais em silêncio.
 */
export async function loadAllPages<T extends Paged<unknown>>(fetchPage: (page: number) => Promise<T>): Promise<T> {
  const first = await fetchPage(1);
  const items = [...first.items];
  // Resposta sem metadados de paginação é tratada como página única.
  const totalPages = first.totalPages ?? 1;
  const totalItems = first.totalItems ?? first.items.length;
  const rest = await fetchPageRange(2, totalPages, fetchPage);
  for (const next of rest) {
    if (!next.items.length || next.totalItems !== totalItems) throw new Error('Dados incompletos ou alterados durante a consulta. Atualize a página.');
    items.push(...next.items);
  }
  if (items.length !== totalItems) throw new Error('Dados incompletos. Atualize a página.');
  return { ...first, items };
}

/** Itens de todas as páginas, para preencher selects de apoio sem cortar a lista (BUG-43). */
export async function loadAllItems<I>(fetchPage: (page: number) => Promise<Paged<I>>): Promise<I[]> {
  return (await loadAllPages(fetchPage)).items;
}
