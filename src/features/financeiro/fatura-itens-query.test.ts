import { ITENS_FILTROS_VAZIOS, contarFiltrosAtivos, escreverItensQuery, lerItensQuery, paramsDosFiltros, type ItensQuery } from './fatura-itens-query';

const base: ItensQuery = { page: 1, pageSize: 50, sortBy: undefined, sortDirection: 'Asc', ...ITENS_FILTROS_VAZIOS };

describe('fatura-itens-query', () => {
  it('lê padrões quando a URL não tem filtros e ignora valores inválidos', () => {
    expect(lerItensQuery(new URLSearchParams('itensPagina=abc&itensPorPagina=-3&itensDirecao=x&itensRecorrente=talvez'))).toEqual(base);
  });

  it('ida e volta preserva filtros e mantém outros parâmetros da URL', () => {
    const query: ItensQuery = {
      page: 3, pageSize: 20, sortBy: 'descricao', sortDirection: 'Desc',
      descricao: 'café', recebedorIds: ['r1', 'r2'], pagadorIds: ['p1'], dataInicial: '2026-12-01', dataFinal: '2026-12-10',
      valorMinimo: '10', valorMaximo: '99,90', gerouReembolso: 'nao', parcelado: 'sim', recorrente: 'sim'
    };
    const params = escreverItensQuery(new URLSearchParams('outro=1'), query);
    expect(params.get('outro')).toBe('1');
    expect(lerItensQuery(params)).toEqual(query);
  });

  it('aceita o filtro antigo de um pagador (itensPagador=p1)', () => {
    expect(lerItensQuery(new URLSearchParams('itensPagador=p1')).pagadorIds).toEqual(['p1']);
  });

  it('omite valores padrão (URL limpa)', () => {
    const params = escreverItensQuery(new URLSearchParams('itensPagina=4&itensDirecao=Desc&itensRecorrente=sim'), { ...base, sortDirection: 'Desc' });
    expect(params.toString()).toBe('');
  });

  it('converte os filtros nos parâmetros da API', () => {
    expect(paramsDosFiltros({
      ...ITENS_FILTROS_VAZIOS, descricao: ' cafe ', recebedorIds: ['r1'], valorMinimo: '1.234,50', valorMaximo: '12.5',
      gerouReembolso: 'sim', parcelado: 'nao', recorrente: 'sim', dataInicial: '2026-12-01'
    })).toEqual({
      descricao: 'cafe', recebedorIds: ['r1'], pagadorIds: undefined, dataInicial: '2026-12-01', dataFinal: undefined,
      valorMinimo: 1234.5, valorMaximo: 12.5, gerouReembolso: true, parcelado: false, ehRecorrente: true
    });
    expect(paramsDosFiltros(ITENS_FILTROS_VAZIOS)).toEqual({
      descricao: undefined, recebedorIds: undefined, pagadorIds: undefined, dataInicial: undefined, dataFinal: undefined,
      valorMinimo: undefined, valorMaximo: undefined, gerouReembolso: undefined, parcelado: undefined, ehRecorrente: undefined
    });
  });

  it('conta filtros ativos (intervalos contam uma vez)', () => {
    expect(contarFiltrosAtivos(ITENS_FILTROS_VAZIOS)).toBe(0);
    expect(contarFiltrosAtivos({ ...ITENS_FILTROS_VAZIOS, dataInicial: 'a', dataFinal: 'b', valorMinimo: '1', recorrente: 'nao' })).toBe(3);
  });
});
