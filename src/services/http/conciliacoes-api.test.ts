import { vi, it, expect, beforeEach } from 'vitest';
import { conciliacoesApi } from './conciliacoes-api';
import { apiClient } from './api-client';
import { cadastrosApi } from './cadastros-api';
vi.mock('./api-client', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('./cadastros-api', () => ({ cadastrosApi: { contasBancarias: { obterPorId: vi.fn() } } }));
beforeEach(() => { vi.clearAllMocks(); vi.mocked(cadastrosApi.contasBancarias.obterPorId).mockResolvedValue({ nome: 'Conta principal' } as never); });
const resumo = { id: 's', nomeArquivo: 'extrato.csv', contaBancariaId: 'b', dataInicio: '2026-09-01', dataFim: '2026-09-02',
  totalItens: 2, itensConciliados: 0, status: 'EmRevisao', criadoEmUtc: '2026-09-03T00:00:00Z', contaBancariaNome: 'Conta principal' };
const paged = (items: unknown[], totalItems = items.length) => ({ data: { items, page: 1, pageSize: 20, totalItems, totalPages: 1 } });
it('lista paginando no servidor, com o nome da conta na resposta e sem GET por conta (PERF-08)', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(paged([resumo], 41));
  const result = await conciliacoesApi.listar({ page: 3, pageSize: 20, search: ' extrato ' });
  expect(apiClient.get).toHaveBeenCalledWith('/conciliacoes/paginado', { params: { page: 3, pageSize: 20, busca: 'extrato' } });
  expect(result.totalCount).toBe(41);
  expect(result.items[0]).toMatchObject({ periodoInicio: '2026-09-01', periodoFim: '2026-09-02', contaBancariaNome: 'Conta principal', status: 'EmAndamento' });
  expect(cadastrosApi.contasBancarias.obterPorId).not.toHaveBeenCalled();
});
it('sem nome da conta na resposta mostra "Conta removida"', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(paged([{ ...resumo, contaBancariaNome: null }]));
  const result = await conciliacoesApi.listar({ page: 1, pageSize: 20 });
  expect(result.items[0].contaBancariaNome).toBe('Conta removida');
});
it('expõe as linhas ignoradas na importação do extrato (LOG-09)', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { ...resumo, itens: [], linhasIgnoradas: 3 } });
  expect((await conciliacoesApi.obterPorId('s')).linhasIgnoradas).toBe(3);
  vi.mocked(apiClient.get).mockResolvedValue({ data: { ...resumo, itens: [] } });
  expect((await conciliacoesApi.obterPorId('s')).linhasIgnoradas).toBe(0);
});
it('usa sugestão plana e calcula ignorados a partir dos itens', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { ...resumo, itens: [
    { id: 'i', data: '2026-09-01', descricao: 'Mercado', valor: -10, status: 'Pendente', sugestaoMovimentacaoId: 'm', scoreSugestao: 0.8 },
    { id: 'j', data: '2026-09-02', descricao: 'Credito', valor: 20, status: 'Ignorado' }
  ] } });
  const result = await conciliacoesApi.obterPorId('s');
  expect(result.itensIgnorados).toBe(1); expect(result.itensPendentes).toBe(1);
  expect(result.itens[0]).toMatchObject({ tipo: 'Debito', sugestao: { movimentacaoId: 'm', score: 0.8 } });
  expect(result.itens[1]).toMatchObject({ tipo: 'Credito', sugestao: null });
});
it('mapeia status Concluida e Pendente corretamente', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(paged([{ ...resumo, status: 'Concluida' }, { ...resumo, id: 's2', status: null }]));
  const result = await conciliacoesApi.listar({ page: 1, pageSize: 20 });
  expect(result.items[0].status).toBe('Concluida');
  expect(result.items[1].status).toBe('Pendente');
});
it('cria conciliação com upload de arquivo', async () => {
  vi.mocked(apiClient.post).mockResolvedValue({ data: { ...resumo, itens: [] } });
  const file = new File(['csv'], 'extrato.csv');
  const result = await conciliacoesApi.criar('b', file);
  expect(result.id).toBe('s');
  expect(apiClient.post).toHaveBeenCalledWith('/conciliacoes', expect.any(FormData));
});
it('concilia e ignora itens via POST (CC-10 do backend)', async () => {
  vi.mocked(apiClient.post).mockResolvedValue({ data: undefined });
  await conciliacoesApi.conciliarItem('c', 'i', { movimentacaoId: 'm' } as never);
  expect(apiClient.post).toHaveBeenCalledWith('/conciliacoes/c/itens/i/conciliar', { movimentacaoId: 'm' });
  await conciliacoesApi.ignorarItem('c', 'i');
  expect(apiClient.post).toHaveBeenCalledWith('/conciliacoes/c/itens/i/ignorar');
  expect(apiClient.patch).not.toHaveBeenCalled();
});
it('lida com itens nulos na resposta de detalhe', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { ...resumo, itens: null } });
  const result = await conciliacoesApi.obterPorId('s');
  expect(result.itens).toEqual([]);
});
it('abre o detalhe mesmo se a conta bancária não existir mais', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { ...resumo, itens: [] } });
  vi.mocked(cadastrosApi.contasBancarias.obterPorId).mockRejectedValue(new Error('404'));
  const result = await conciliacoesApi.obterPorId('s');
  expect(result.contaBancariaNome).toBe('Conta removida');
});
it('traz os dados da movimentação sugerida e da vinculada no próprio item (UX-W-22)', async () => {
  const mov = { id: 'm', data: '2026-09-01', valor: 10, tipo: 'Saida', descricao: 'Mercado X', statusCodigo: 'CONCILIADA', statusNome: 'Conciliada' };
  vi.mocked(apiClient.get).mockResolvedValue({ data: { ...resumo, itens: [
    { id: 'i', data: '2026-09-01', descricao: 'Mercado', valor: -10, status: 'Pendente', sugestaoMovimentacaoId: 'm', scoreSugestao: 0.8, sugestaoMovimentacao: mov },
    { id: 'j', data: '2026-09-02', descricao: 'Pix', valor: 20, status: 'Conciliado', movimentacaoVinculadaId: 'n',
      movimentacaoVinculada: { id: 'n', data: '2026-09-02', valor: 20, tipo: 'Entrada', descricao: null, statusCodigo: null, statusNome: null } }
  ] } });
  const result = await conciliacoesApi.obterPorId('s');
  expect(result.itens[0].sugestao?.movimentacao).toEqual({ ...mov, tipo: 'Saida' });
  expect(result.itens[0].movimentacaoVinculada).toBeNull();
  expect(result.itens[1].movimentacaoVinculada).toMatchObject({ id: 'n', tipo: 'Entrada', descricao: '' });
});
it('cria o lançamento a partir do item do extrato (UX-W-22)', async () => {
  vi.mocked(apiClient.post).mockResolvedValue({ data: { itemId: 'i', movimentacaoId: 'm', contaPagarId: 'cp', contaReceberId: null } });
  const payload = { descricao: 'Mercado', contraparteId: 'p', formaPagamentoId: 'f', rateios: [{ contaGerencialId: 'g', valor: 10 }] };
  const result = await conciliacoesApi.criarLancamento('c', 'i', payload);
  expect(apiClient.post).toHaveBeenCalledWith('/conciliacoes/c/itens/i/criar-lancamento', payload);
  expect(result.contaPagarId).toBe('cp');
});
it('busca candidatos do item e desfaz a conciliação no backend', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: [{ id: 'm', data: '2026-09-05', valor: 10, tipo: 'Saida', descricao: null, statusCodigo: 'R', statusNome: 'Realizada' }] });
  const candidatos = await conciliacoesApi.candidatos('c', 'i');
  expect(apiClient.get).toHaveBeenCalledWith('/conciliacoes/c/itens/i/candidatos');
  expect(candidatos.map((m) => m.id)).toEqual(['m']);
  vi.mocked(apiClient.post).mockResolvedValue({ data: undefined });
  await conciliacoesApi.desfazerItem('c', 'i');
  expect(apiClient.post).toHaveBeenCalledWith('/conciliacoes/c/itens/i/desfazer');
});
