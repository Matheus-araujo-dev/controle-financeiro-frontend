/* global self, caches, URL, Response */
// Service Worker — recebe arquivos do "Compartilhar" do sistema (share_target do manifesto).
// O app do banco compartilha o PDF da fatura; o POST chega aqui, os arquivos vão para um cache
// temporário e a navegação segue para a lista de faturas, que os coloca na fila de importação
// (src/features/financeiro/importar-fatura-compartilhada.ts lê e apaga o cache).
const SHARE_PATH = '/faturas/compartilhar';
const SHARE_CACHE = 'fatura-compartilhada';
const MAX_ARQUIVOS = 10;

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.origin !== self.location.origin || url.pathname !== SHARE_PATH) return;
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const arquivos = form.getAll('arquivo').filter(item => typeof item !== 'string').slice(0, MAX_ARQUIVOS);
        // Cada compartilhamento substitui o anterior: nada fica acumulado no aparelho.
        await caches.delete(SHARE_CACHE);
        const cache = await caches.open(SHARE_CACHE);
        await Promise.all(
          arquivos.map((arquivo, index) =>
            cache.put(
              `/__fatura-compartilhada/${index}`,
              new Response(arquivo, {
                headers: {
                  'Content-Type': arquivo.type || 'application/octet-stream',
                  'X-Nome-Arquivo': encodeURIComponent(arquivo.name || `fatura-${index + 1}.pdf`)
                }
              })
            )
          )
        );
        return Response.redirect(`/faturas?compartilhado=${arquivos.length}`, 303);
      } catch {
        return Response.redirect('/faturas?compartilhado=0', 303);
      }
    })()
  );
});
