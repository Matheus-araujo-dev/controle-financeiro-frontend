import { escreverItensQuery, lerItensQuery } from './fatura-itens-query';

describe('fatura-itens-query', () => {
  it('lê padrões quando a URL não tem filtros e ignora valores inválidos', () => {
    expect(lerItensQuery(new URLSearchParams('itensPagina=abc&itensPorPagina=-3&itensDirecao=x'))).toEqual({
      page: 1, pageSize: 50, sortBy: undefined, sortDirection: 'Asc', pagadorId: ''
    });
  });

  it('ida e volta preserva filtros e mantém outros parâmetros da URL', () => {
    const query = { page: 3, pageSize: 20, sortBy: 'descricao', sortDirection: 'Desc' as const, pagadorId: 'p1' };
    const params = escreverItensQuery(new URLSearchParams('outro=1'), query);
    expect(params.get('outro')).toBe('1');
    expect(lerItensQuery(params)).toEqual(query);
  });

  it('omite valores padrão (URL limpa)', () => {
    const params = escreverItensQuery(new URLSearchParams('itensPagina=4&itensDirecao=Desc'), {
      page: 1, pageSize: 50, sortBy: undefined, sortDirection: 'Desc', pagadorId: ''
    });
    expect(params.toString()).toBe('');
  });
});
