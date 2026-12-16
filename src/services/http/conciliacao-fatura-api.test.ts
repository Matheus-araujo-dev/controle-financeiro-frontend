import { conciliacaoFaturaApi, validarArquivoFatura } from './conciliacao-fatura-api';
import { apiClient } from './api-client';

vi.mock('./api-client', () => ({
  apiClient: {
    post: vi.fn().mockResolvedValue({ data: { id: 'imp1' } }),
    get: vi.fn().mockResolvedValue({ data: { id: 'x' } }),
    put: vi.fn().mockResolvedValue({ data: { resultados: [] } })
  }
}));

beforeEach(() => vi.clearAllMocks());

const arquivo = (nome: string, tamanho: number) => ({ name: nome, size: tamanho });

describe('validação do arquivo antes do envio', () => {
  it.each([
    ['fatura.PDF', 20 * 1024 * 1024, null],
    ['extrato.ofx', 5 * 1024 * 1024, null],
    ['grande.pdf', 20 * 1024 * 1024 + 1, 'O PDF deve ter até 20 MB.'],
    ['grande.csv', 5 * 1024 * 1024 + 1, 'Arquivos CSV e OFX devem ter até 5 MB.'],
    ['vazio.pdf', 0, 'Arquivo vazio.'],
    ['foto.png', 10, 'Envie a fatura em PDF, CSV ou OFX.']
  ])('%s', (nome, tamanho, esperado) => {
    expect(validarArquivoFatura(arquivo(nome, tamanho))).toBe(esperado);
  });
});

describe('envio', () => {
  it('envia só o arquivo quando nada mais é informado, sem toast global', async () => {
    const file = new File(['pdf'], 'fatura.pdf', { type: 'application/pdf' });
    await expect(conciliacaoFaturaApi.enviar(file)).resolves.toEqual({ id: 'imp1' });
    const [url, form, config] = vi.mocked(apiClient.post).mock.calls[0];
    expect(url).toBe('/faturas/importacoes');
    expect([...(form as FormData).keys()]).toEqual(['arquivo']);
    expect(config).toEqual({ _silentError: true });
  });
  it('inclui senha, cartão e fatura quando informados', async () => {
    await conciliacaoFaturaApi.enviar(new File(['pdf'], 'fatura.pdf'), { senha: '123', cartaoId: 'c1', faturaId: 'f1' });
    const form = vi.mocked(apiClient.post).mock.calls[0][1] as FormData;
    expect(Object.fromEntries([...form.entries()].filter(([k]) => k !== 'arquivo'))).toEqual({ senha: '123', cartaoId: 'c1', faturaId: 'f1' });
  });
  it('consulta e retoma o envio pelo id', async () => {
    await conciliacaoFaturaApi.obterImportacao('imp1');
    expect(apiClient.get).toHaveBeenCalledWith('/faturas/importacoes/imp1', { _silentError: true });
    await conciliacaoFaturaApi.retomar('imp1', { senha: '123' });
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/importacoes/imp1/retomar', { senha: '123' }, { _silentError: true });
    await conciliacaoFaturaApi.cancelarImportacao('imp1');
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/importacoes/imp1/cancelar', undefined, { _silentError: true });
  });
});

describe('revisão', () => {
  it('usa os endereços da sessão', async () => {
    await conciliacaoFaturaApi.listar('f');
    expect(apiClient.get).toHaveBeenCalledWith('/faturas/f/conciliacoes');
    await conciliacaoFaturaApi.obter('f', 's');
    expect(apiClient.get).toHaveBeenCalledWith('/faturas/f/conciliacoes/s');
    await conciliacaoFaturaApi.processarLote('f', 's', { itens: [{ itemId: 'i', acao: 'ignorar' }] });
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/f/conciliacoes/s/itens/lote', { itens: [{ itemId: 'i', acao: 'ignorar' }] }, { timeout: 120_000, _silentError: true });
    await conciliacaoFaturaApi.processarRevisao('f', 's', { itens: [{ itemId: 'i', acao: 'ignorar' }] });
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/f/conciliacoes/s/revisao', { itens: [{ itemId: 'i', acao: 'ignorar' }] }, { timeout: 300_000, _silentError: true });
    await conciliacaoFaturaApi.salvarRascunhos('f', 's', [{ itemId: 'i', dados: { a: 1 }, atualizadoEmUtc: 'v1' }]);
    expect(apiClient.put).toHaveBeenCalledWith('/faturas/f/conciliacoes/s/rascunhos', { itens: [{ itemId: 'i', dados: { a: 1 }, atualizadoEmUtc: 'v1' }] }, { _silentError: true });
    await conciliacaoFaturaApi.aceitarLeituraParcial('f', 's');
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/f/conciliacoes/s/aceitar-leitura-parcial');
    await conciliacaoFaturaApi.sugerir('f', 's');
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/f/conciliacoes/s/sugerir', null, { timeout: 120_000 });
    await conciliacaoFaturaApi.previaReembolso('f', 's', 'i', {} as never);
    expect(apiClient.post).toHaveBeenCalledWith('/faturas/f/conciliacoes/s/itens/i/previa-reembolso', {});
  });
});
