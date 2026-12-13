/* global self, clients */
// Service Worker — Web Push handler

// Só caminhos da própria aplicação: o destino vem do payload do push.
function safePath(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

self.addEventListener('push', event => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Alerta financeiro', body: event.data.text() };
  }
  const options = {
    body: payload.body ?? '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: safePath(payload.url) }
  };
  // Com `tag`, um alerta substitui o anterior do mesmo assunto; `renotify` garante novo aviso.
  // Sem `tag`, cada alerta vira uma notificação própria.
  if (payload.tag) {
    options.tag = String(payload.tag);
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(payload.title ?? 'Alerta financeiro', options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = safePath(event.notification.data?.url);
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const existing = list.find(client => 'focus' in client);
      if (!existing) return clients.openWindow(url);
      // `navigate` rejeita em janelas não controladas por este service worker: abre outra.
      return existing
        .focus()
        .then(client => (client ?? existing).navigate(url))
        .catch(() => clients.openWindow(url));
    })
  );
});
