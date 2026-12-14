/**
 * Arquivos recebidos pelo "Compartilhar" do sistema (share_target do manifesto).
 *
 * O service worker (`public/share-target.js`) intercepta o POST de compartilhamento, guarda
 * cada arquivo neste cache e redireciona para `/faturas?compartilhado=1`. A tela lê os
 * arquivos daqui, apaga o cache e os coloca na fila de importação.
 */
export const CACHE_FATURA_COMPARTILHADA = 'fatura-compartilhada';
export const HEADER_NOME_COMPARTILHADO = 'X-Nome-Arquivo';

/** Lê e remove os arquivos compartilhados. Devolve lista vazia quando não há nenhum. */
export async function lerArquivosCompartilhados(): Promise<File[]> {
  if (typeof caches === 'undefined') return [];
  const cache = await caches.open(CACHE_FATURA_COMPARTILHADA);
  const requests = await cache.keys();
  const arquivos: File[] = [];
  for (const request of requests) {
    const response = await cache.match(request);
    if (!response) continue;
    const blob = await response.blob();
    const nome = decodeURIComponent(response.headers.get(HEADER_NOME_COMPARTILHADO) ?? '') || 'fatura.pdf';
    arquivos.push(new File([blob], nome, { type: blob.type || 'application/octet-stream' }));
  }
  await caches.delete(CACHE_FATURA_COMPARTILHADA);
  return arquivos;
}
