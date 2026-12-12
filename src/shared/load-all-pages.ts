type Paged<T> = { items: T[]; totalPages: number; totalItems: number };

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
  for (let page = 2; page <= totalPages; page++) {
    const next = await fetchPage(page);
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
