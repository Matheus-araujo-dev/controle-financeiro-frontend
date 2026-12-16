/** Filtros, ordenação e paginação dos itens da fatura persistidos na URL. */
export type SimNao = '' | 'sim' | 'nao';

export type ItensQuery = {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDirection: 'Asc' | 'Desc';
  descricao: string;
  recebedorIds: string[];
  pagadorIds: string[];
  dataInicial: string;
  dataFinal: string;
  valorMinimo: string;
  valorMaximo: string;
  gerouReembolso: SimNao;
  parcelado: SimNao;
  recorrente: SimNao;
};

/** Filtros dos itens (sem paginação/ordenação): o que o painel de filtros edita. */
export type ItensFiltros = Pick<
  ItensQuery,
  'descricao' | 'recebedorIds' | 'pagadorIds' | 'dataInicial' | 'dataFinal' | 'valorMinimo' | 'valorMaximo' | 'gerouReembolso' | 'parcelado' | 'recorrente'
>;

export const ITENS_FILTROS_VAZIOS: ItensFiltros = {
  descricao: '',
  recebedorIds: [],
  pagadorIds: [],
  dataInicial: '',
  dataFinal: '',
  valorMinimo: '',
  valorMaximo: '',
  gerouReembolso: '',
  parcelado: '',
  recorrente: ''
};

export const ITENS_PAGE_SIZE_PADRAO = 50;

function inteiroPositivo(valor: string | null, padrao: number) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : padrao;
}

function lista(valor: string | null): string[] {
  return (valor ?? '').split(',').map((v) => v.trim()).filter(Boolean);
}

function simNao(valor: string | null): SimNao {
  return valor === 'sim' || valor === 'nao' ? valor : '';
}

/** Lê os filtros dos itens da URL (`itensPagina`, `itensPorPagina`, `itensOrdem`, `itensDirecao`, `itensPagador`, ...). */
export function lerItensQuery(params: URLSearchParams): ItensQuery {
  return {
    page: inteiroPositivo(params.get('itensPagina'), 1),
    pageSize: inteiroPositivo(params.get('itensPorPagina'), ITENS_PAGE_SIZE_PADRAO),
    sortBy: params.get('itensOrdem') || undefined,
    sortDirection: params.get('itensDirecao') === 'Desc' ? 'Desc' : 'Asc',
    descricao: params.get('itensDescricao') ?? '',
    recebedorIds: lista(params.get('itensRecebedor')),
    pagadorIds: lista(params.get('itensPagador')),
    dataInicial: params.get('itensDataInicial') ?? '',
    dataFinal: params.get('itensDataFinal') ?? '',
    valorMinimo: params.get('itensValorMin') ?? '',
    valorMaximo: params.get('itensValorMax') ?? '',
    gerouReembolso: simNao(params.get('itensReembolso')),
    parcelado: simNao(params.get('itensParcelado')),
    recorrente: simNao(params.get('itensRecorrente'))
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
  definir('itensDescricao', query.descricao || undefined);
  definir('itensRecebedor', query.recebedorIds.join(',') || undefined);
  definir('itensPagador', query.pagadorIds.join(',') || undefined);
  definir('itensDataInicial', query.dataInicial || undefined);
  definir('itensDataFinal', query.dataFinal || undefined);
  definir('itensValorMin', query.valorMinimo || undefined);
  definir('itensValorMax', query.valorMaximo || undefined);
  definir('itensReembolso', query.gerouReembolso || undefined);
  definir('itensParcelado', query.parcelado || undefined);
  definir('itensRecorrente', query.recorrente || undefined);
  return proximo;
}

function boolDe(valor: SimNao): boolean | undefined {
  return valor === 'sim' ? true : valor === 'nao' ? false : undefined;
}

function numeroDe(valor: string): number | undefined {
  if (!valor.trim()) return undefined;
  const texto = valor.trim();
  const n = Number(texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto);
  return Number.isFinite(n) ? n : undefined;
}

/** Parâmetros da API `GET /faturas/{id}/itens` para os filtros informados. */
export function paramsDosFiltros(filtros: ItensFiltros) {
  return {
    descricao: filtros.descricao.trim() || undefined,
    recebedorIds: filtros.recebedorIds.length ? filtros.recebedorIds : undefined,
    pagadorIds: filtros.pagadorIds.length ? filtros.pagadorIds : undefined,
    dataInicial: filtros.dataInicial || undefined,
    dataFinal: filtros.dataFinal || undefined,
    valorMinimo: numeroDe(filtros.valorMinimo),
    valorMaximo: numeroDe(filtros.valorMaximo),
    gerouReembolso: boolDe(filtros.gerouReembolso),
    parcelado: boolDe(filtros.parcelado),
    ehRecorrente: boolDe(filtros.recorrente)
  };
}

/** Quantidade de filtros ativos (badge do botão "Filtros" no celular). */
export function contarFiltrosAtivos(filtros: ItensFiltros): number {
  return [
    filtros.descricao.trim(),
    filtros.recebedorIds.length,
    filtros.pagadorIds.length,
    filtros.dataInicial || filtros.dataFinal,
    filtros.valorMinimo || filtros.valorMaximo,
    filtros.gerouReembolso,
    filtros.parcelado,
    filtros.recorrente
  ].filter(Boolean).length;
}
