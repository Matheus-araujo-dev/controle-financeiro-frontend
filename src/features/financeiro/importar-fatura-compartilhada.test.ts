import { CACHE_FATURA_COMPARTILHADA, HEADER_NOME_COMPARTILHADO, lerArquivosCompartilhados } from './importar-fatura-compartilhada';

afterEach(() => vi.unstubAllGlobals());

it('devolve lista vazia quando o navegador não tem Cache Storage', async () => {
  vi.stubGlobal('caches', undefined);
  await expect(lerArquivosCompartilhados()).resolves.toEqual([]);
});

it('lê os arquivos guardados pelo service worker e apaga o cache', async () => {
  const resposta = (nome: string | null, tipo: string) => ({
    blob: async () => new Blob(['conteudo'], { type: tipo }),
    headers: { get: (h: string) => (h === HEADER_NOME_COMPARTILHADO ? nome : null) }
  });
  const guardados = new Map<string, unknown>([
    ['/a', resposta(encodeURIComponent('fatura março.pdf'), 'application/pdf')],
    ['/b', resposta(null, '')],
    ['/c', undefined]
  ]);
  const cache = { keys: async () => [...guardados.keys()], match: async (k: string) => guardados.get(k) };
  const caches = { open: vi.fn().mockResolvedValue(cache), delete: vi.fn().mockResolvedValue(true) };
  vi.stubGlobal('caches', caches);

  const arquivos = await lerArquivosCompartilhados();
  expect(caches.open).toHaveBeenCalledWith(CACHE_FATURA_COMPARTILHADA);
  expect(arquivos.map((f) => [f.name, f.type])).toEqual([['fatura março.pdf', 'application/pdf'], ['fatura.pdf', 'application/octet-stream']]);
  expect(caches.delete).toHaveBeenCalledWith(CACHE_FATURA_COMPARTILHADA);
});
