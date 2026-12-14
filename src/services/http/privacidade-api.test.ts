import { privacidadeApi } from './privacidade-api';
import { apiClient } from './api-client';
import { downloadBlob } from '../../shared/export/workbook';

vi.mock('./api-client', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../../shared/export/workbook', () => ({ downloadBlob: vi.fn() }));

describe('privacidadeApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T15:00:00Z') });
  });
  afterEach(() => vi.useRealTimers());

  it('baixa meus dados com o nome enviado pelo servidor', async () => {
    const blob = new Blob(['{}'], { type: 'application/json' });
    vi.mocked(apiClient.get).mockResolvedValue({ data: blob, headers: { 'content-disposition': 'attachment; filename=meus-dados-20261214.json' } } as never);

    expect(await privacidadeApi.exportarMeusDados()).toBe('meus-dados-20261214.json');

    expect(apiClient.get).toHaveBeenCalledWith('/privacidade/exportacao', { responseType: 'blob', timeout: 60_000 });
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'meus-dados-20261214.json');
  });

  it('sem Content-Disposition visível usa um nome com a data de hoje; o ZIP da família tem prazo longo', async () => {
    const blob = new Blob(['zip'], { type: 'application/zip' });
    vi.mocked(apiClient.get).mockResolvedValue({ data: blob, headers: {} } as never);

    expect(await privacidadeApi.exportarMeusDados()).toBe('meus-dados-2026-12-14.json');
    expect(await privacidadeApi.exportarDadosDaFamilia()).toBe('familia-2026-12-14.zip');

    expect(apiClient.get).toHaveBeenLastCalledWith('/privacidade/exportacao/familia', { responseType: 'blob', timeout: 300_000 });
  });

  it('envia as exclusões com a confirmação e o id_token, com credenciais (o cookie é apagado na resposta)', async () => {
    const resultado = { usuarioAnonimizado: true, familiasExpurgadas: 1, familiasComExpurgoPendente: 0 };
    vi.mocked(apiClient.post).mockResolvedValue({ data: resultado } as never);

    expect(await privacidadeApi.excluirConta({ confirmacao: 'eu@x.com', idToken: 'tok' })).toEqual(resultado);
    await privacidadeApi.excluirFamilia({ confirmacao: 'Casa' });

    expect(apiClient.post).toHaveBeenCalledWith('/privacidade/exclusao-conta', { confirmacao: 'eu@x.com', idToken: 'tok' }, { withCredentials: true });
    expect(apiClient.post).toHaveBeenCalledWith('/privacidade/exclusao-familia', { confirmacao: 'Casa' }, { withCredentials: true });
  });
});
