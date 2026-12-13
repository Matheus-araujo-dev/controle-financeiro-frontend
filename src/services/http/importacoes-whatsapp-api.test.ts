import { importacoesWhatsappApi } from './importacoes-whatsapp-api';
import { apiClient } from './api-client';

vi.mock('../../shared/export/workbook', () => ({ downloadBlob: vi.fn() }));
import { downloadBlob } from '../../shared/export/workbook';

vi.mock('./api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn()
  }
}));

describe('importacoesWhatsappApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls the expected endpoints for list, detail, review, approval and reprocess', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { items: [] } } as never);
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: 'iw1' } } as never);

    await importacoesWhatsappApi.listar({ page: 1, pageSize: 10, search: 'academia', statusCodigo: 'PENDENTE_REVISAO' });
    await importacoesWhatsappApi.obterPorId('iw1');
    await importacoesWhatsappApi.reprocessar('iw1');
    await importacoesWhatsappApi.aprovarImportacao('iw1', {
      recebedorFaturaId: 'p2',
      pagadorFaturaId: 'p1',
      cartaoIds: ['cartao1', 'cartao2']
    });
    await importacoesWhatsappApi.reabrirImportacao('iw1');
    await importacoesWhatsappApi.confirmarItem('item1', {
      observacao: 'Confirmado manualmente',
      descricaoAjustada: 'URBANUS BURGUER',
      contaGerencialId: 'cg1',
      pagadorId: 'p1',
      dataVencimentoContaReceber: '2026-04-13',
      gerarContaReceber: true,
      marcarComoRecorrente: true
    });
    await importacoesWhatsappApi.rejeitarItem('item2', {
      observacao: 'Arquivo invalido',
      descricaoAjustada: null,
      contaGerencialId: null,
      pagadorId: null,
      dataVencimentoContaReceber: null,
      gerarContaReceber: false,
      marcarComoRecorrente: false
    });

    expect(apiClient.get).toHaveBeenCalledWith('/importacoes-whatsapp', {
      params: {
        page: 1,
        pageSize: 10,
        search: 'academia',
        statusCodigo: 'PENDENTE_REVISAO'
      }
    });
    expect(apiClient.get).toHaveBeenCalledWith('/importacoes-whatsapp/iw1');
    expect(apiClient.post).toHaveBeenCalledWith('/importacoes-whatsapp/iw1/reprocessar', undefined, { timeout: 120_000 });
    expect(apiClient.post).toHaveBeenCalledWith('/importacoes-whatsapp/iw1/confirmar', {
      recebedorFaturaId: 'p2',
      pagadorFaturaId: 'p1',
      cartaoIds: ['cartao1', 'cartao2']
    });
    expect(apiClient.post).toHaveBeenCalledWith('/importacoes-whatsapp/iw1/reabrir', undefined);
    expect(apiClient.post).toHaveBeenCalledWith('/importacoes-whatsapp/itens/item1/confirmar', {
      observacao: 'Confirmado manualmente',
      descricaoAjustada: 'URBANUS BURGUER',
      contaGerencialId: 'cg1',
      pagadorId: 'p1',
      dataVencimentoContaReceber: '2026-04-13',
      gerarContaReceber: true,
      marcarComoRecorrente: true
    });
    expect(apiClient.post).toHaveBeenCalledWith('/importacoes-whatsapp/itens/item2/rejeitar', {
      observacao: 'Arquivo invalido',
      descricaoAjustada: null,
      contaGerencialId: null,
      pagadorId: null,
      dataVencimentoContaReceber: null,
      gerarContaReceber: false,
      marcarComoRecorrente: false
    });
  });

  it('baixa o documento original autenticado, com o nome do Content-Disposition (UX-W-23)', async () => {
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    vi.mocked(apiClient.get).mockResolvedValue({
      data: blob,
      headers: { 'content-disposition': "attachment; filename=fatura.pdf; filename*=UTF-8''fatura%20mar%C3%A7o.pdf" }
    } as never);
    await importacoesWhatsappApi.baixarDocumento('iw1', 'importacoes/2026/original.pdf');
    expect(apiClient.get).toHaveBeenCalledWith('/importacoes-whatsapp/iw1/documento', { responseType: 'blob' });
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'fatura março.pdf');
  });

  it('sem Content-Disposition usa o nome do caminho salvo', async () => {
    const blob = new Blob(['x']);
    vi.mocked(apiClient.get).mockResolvedValue({ data: blob, headers: {} } as never);
    await importacoesWhatsappApi.baixarDocumento('iw1', 'importacoes/2026/original.pdf');
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'original.pdf');
  });
});
