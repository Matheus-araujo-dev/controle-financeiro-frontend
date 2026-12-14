import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CACHE_FATURA_COMPARTILHADA, HEADER_NOME_COMPARTILHADO } from './importar-fatura-compartilhada';

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

type FetchEvent = { request: { url: string; method: string; formData: () => Promise<{ getAll: (k: string) => unknown[] }> }; respondWith: (r: Promise<unknown>) => void };

/** Executa `public/share-target.js` com um `self` de mentira e devolve o ouvinte de `fetch` registrado. */
function carregar() {
  const guardados = new Map<string, { corpo: unknown; headers: Record<string, string> }>();
  const caches = {
    delete: vi.fn(async () => {
      guardados.clear();
      return true;
    }),
    open: vi.fn(async () => ({ put: async (chave: string, resposta: { corpo: unknown; headers: Record<string, string> }) => void guardados.set(chave, resposta) }))
  };
  class FakeResponse {
    corpo: unknown;
    headers: Record<string, string>;
    constructor(corpo: unknown, init: { headers: Record<string, string> }) {
      this.corpo = corpo;
      this.headers = init.headers;
    }
    static redirect(url: string, status: number) {
      return { redirect: url, status };
    }
  }
  let ouvinte: ((event: FetchEvent) => void) | undefined;
  const self = { location: { origin: 'https://app.exemplo' }, addEventListener: (tipo: string, fn: (event: FetchEvent) => void) => tipo === 'fetch' && (ouvinte = fn) };
  new Function('self', 'caches', 'Response', read('public/share-target.js'))(self, caches, FakeResponse);
  const disparar = async (request: Partial<FetchEvent['request']>) => {
    let resposta: Promise<unknown> | undefined;
    ouvinte!({ request: { url: 'https://app.exemplo/faturas/compartilhar', method: 'POST', formData: async () => ({ getAll: () => [] }), ...request }, respondWith: (r) => (resposta = r) });
    return resposta ? await resposta : undefined;
  };
  return { caches, guardados, disparar };
}

describe('share_target do PWA', () => {
  it('o manifesto declara o recebimento de arquivos de fatura e o atalho de importação', () => {
    const manifest = JSON.parse(read('public/manifest.json')) as {
      shortcuts: { url: string; name: string }[];
      share_target: { action: string; method: string; enctype: string; params: { files: { name: string; accept: string[] }[] } };
    };
    expect(manifest.share_target).toMatchObject({ action: '/faturas/compartilhar', method: 'POST', enctype: 'multipart/form-data' });
    expect(manifest.share_target.params.files[0].name).toBe('arquivo');
    expect(manifest.share_target.params.files[0].accept).toEqual(expect.arrayContaining(['application/pdf', '.pdf', '.csv', '.ofx']));
    expect(manifest.shortcuts).toContainEqual(expect.objectContaining({ name: 'Importar fatura', url: '/faturas?importar=1' }));
  });

  it('o service worker gerado e o de reserva carregam o tratador de compartilhamento', () => {
    expect(read('vite.config.ts')).toContain("'/share-target.js'");
    expect(read('public/sw.js')).toContain("importScripts('/share-target.js')");
    const script = read('public/share-target.js');
    expect(script).toContain(`'${CACHE_FATURA_COMPARTILHADA}'`);
    expect(script).toContain(`'${HEADER_NOME_COMPARTILHADO}'`);
  });

  it('guarda os arquivos compartilhados e redireciona para a lista de faturas', async () => {
    const { caches, guardados, disparar } = carregar();
    const pdf = { name: 'fatura março.pdf', type: 'application/pdf' };
    const semNome = { name: '', type: '' };
    const resposta = await disparar({ formData: async () => ({ getAll: () => [pdf, 'texto solto', semNome] }) });
    expect(resposta).toEqual({ redirect: '/faturas?compartilhado=2', status: 303 });
    expect(caches.delete).toHaveBeenCalledWith(CACHE_FATURA_COMPARTILHADA);
    expect(guardados.get('/__fatura-compartilhada/0')).toMatchObject({ corpo: pdf, headers: { 'Content-Type': 'application/pdf', [HEADER_NOME_COMPARTILHADO]: 'fatura%20mar%C3%A7o.pdf' } });
    expect(guardados.get('/__fatura-compartilhada/1')?.headers).toEqual({ 'Content-Type': 'application/octet-stream', [HEADER_NOME_COMPARTILHADO]: 'fatura-2.pdf' });
  });

  it('não interfere em outros pedidos e nunca deixa o usuário numa tela de erro', async () => {
    const { disparar } = carregar();
    expect(await disparar({ method: 'GET' })).toBeUndefined();
    expect(await disparar({ url: 'https://app.exemplo/faturas' })).toBeUndefined();
    expect(await disparar({ url: 'https://outro.exemplo/faturas/compartilhar' })).toBeUndefined();
    const falha = await disparar({ formData: async () => Promise.reject(new Error('corpo ilegível')) });
    expect(falha).toEqual({ redirect: '/faturas?compartilhado=0', status: 303 });
  });
});
