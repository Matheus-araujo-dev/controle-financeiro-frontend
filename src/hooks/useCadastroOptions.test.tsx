import { QueryClient } from '@tanstack/react-query';
import { contasBancariasOptionsQuery, pessoasOptionsQuery } from './useCadastroOptions';
import { cadastrosApi } from '../services/http/cadastros-api';

vi.mock('../services/http/cadastros-api', () => ({
  cadastrosApi: { pessoas: { listar: vi.fn() }, contasBancarias: { listar: vi.fn() } }
}));

const pagina = (page: number, ids: string[]) => ({ items: ids.map((id) => ({ id, nome: id })), page, pageSize: 200, totalItems: 3, totalPages: 2 });

describe('consultas de apoio compartilhadas (R2-FE-14)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pessoas: a chave compartilhada sempre guarda todas as páginas', async () => {
    vi.mocked(cadastrosApi.pessoas.listar).mockImplementation(async ({ page }) => pagina(page, page === 1 ? ['a', 'b'] : ['c']) as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = await client.fetchQuery(pessoasOptionsQuery);
    expect(data.items.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(cadastrosApi.pessoas.listar).toHaveBeenCalledWith({ page: 2, pageSize: 200, search: '', ativo: true });
    expect(client.getQueryData(['pessoas', 'options'])).toBe(data);
  });

  it('contas bancárias: idem', async () => {
    vi.mocked(cadastrosApi.contasBancarias.listar).mockImplementation(async ({ page }) => pagina(page, page === 1 ? ['x', 'y'] : ['z']) as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = await client.fetchQuery(contasBancariasOptionsQuery);
    expect(data.items).toHaveLength(3);
    expect(cadastrosApi.contasBancarias.listar).toHaveBeenCalledTimes(2);
  });
});
