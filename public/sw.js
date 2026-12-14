// Worker usado apenas em desenvolvimento (`npm run dev`): no build o `sw.js`
// é gerado pelo Workbox (vite-plugin-pwa), que importa o mesmo handler.
// Mantém uma única implementação do push em `push-handler.js`.
importScripts('/push-handler.js');
importScripts('/share-target.js');
