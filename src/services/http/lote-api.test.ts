import { lerOperacaoId, loteApi } from './lote-api';
import { apiClient } from './api-client';

describe('lote-api', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lê o id da operação do cabeçalho', () => {
    expect(lerOperacaoId({ 'x-operacao-id': 'op-1' })).toBe('op-1');
    expect(lerOperacaoId({ get: (nome: string) => (nome === 'x-operacao-id' ? 'op-2' : undefined) })).toBe('op-2');
    expect(lerOperacaoId({})).toBeNull();
    expect(lerOperacaoId(undefined)).toBeNull();
  });

  it('envia o lote com simular e atomico', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { ok: 1 } });
    await loteApi.executar('pessoas', [{ acao: 'excluir', id: 'p1' }], { simular: true });
    expect(post).toHaveBeenCalledWith('/pessoas/lote', { itens: [{ acao: 'excluir', id: 'p1' }], atomico: false }, { params: { simular: true } });
    await loteApi.restaurar([{ tipo: 'pessoa', id: 'p1' }]);
    expect(post).toHaveBeenLastCalledWith('/lixeira/restaurar', { itens: [{ tipo: 'pessoa', id: 'p1' }], atomico: false }, { params: undefined });
    await loteApi.desfazer('op-1');
    expect(post).toHaveBeenLastCalledWith('/operacoes/op-1/desfazer');
  });

  it('exclui devolvendo a operação e lista a lixeira', async () => {
    vi.spyOn(apiClient, 'delete').mockResolvedValue({ headers: { 'x-operacao-id': 'op-9' } });
    expect(await loteApi.excluir('contas-pagar', 'c1')).toBe('op-9');
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { itens: [], total: 0, pagina: 1, tamanhoPagina: 20 } });
    await loteApi.listarLixeira({ tipo: 'pessoa' });
    expect(get).toHaveBeenCalledWith('/lixeira', { params: { tipo: 'pessoa' } });
  });
});
