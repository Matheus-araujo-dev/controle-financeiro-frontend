/** Filtros, ordenação e paginação dos itens da fatura persistidos na URL. */
export type ItensQuery = {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDirection: 'Asc' | 'Desc';
  pagadorId: string;
};

export const ITENS_PAGE_SIZE_PADRAO = 50;

function inteiroPositivo(valor: string | null, padrao: number) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : padrao;
}

/** Lê os filtros dos itens da URL (`itensPagina`, `itensPorPagina`, `itensOrdem`, `itensDirecao`, `itensPagador`). */
export function lerItensQuery(params: URLSearchParams): ItensQuery {
  return {
    page: inteiroPositivo(params.get('itensPagina'), 1),
    pageSize: inteiroPositivo(params.get('itensPorPagina'), ITENS_PAGE_SIZE_PADRAO),
    sortBy: params.get('itensOrdem') || undefined,
    sortDirection: params.get('itensDirecao') === 'Desc' ? 'Desc' : 'Asc',
    pagadorId: params.get('itensPagador') ?? ''
  };
}

/** Grava os filtros dos itens na URL, omitindo os valores padrão (URL limpa sem filtros). */
export function escreverItensQuery(atual: URLSearchParams, query: ItensQuery): URLSearchParams {
  const proximo = new URLSearchParams(atual);
  const definir = (chave: string, valor: string | undefined) => {
    if (valor) proximo.set(chave, valor);
    else proximo.delete(chave);
  };
  definir('itensPagina', query.page > 1 ? String(query.page) : undefined);
  definir('itensPorPagina', query.pageSize !== ITENS_PAGE_SIZE_PADRAO ? String(query.pageSize) : undefined);
  definir('itensOrdem', query.sortBy);
  definir('itensDirecao', query.sortBy && query.sortDirection === 'Desc' ? 'Desc' : undefined);
  definir('itensPagador', query.pagadorId || undefined);
  return proximo;
}
