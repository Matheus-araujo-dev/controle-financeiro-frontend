import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../ui/Button';

/**
 * UX-M-13: checa atualização a cada 20 min e quando o app volta ao primeiro plano (antes:
 * a cada 60 s, gastando rede/bateria). O banner fica acima da bottom nav e abaixo de modais
 * (z-60 < z-80 dos sheets/diálogos), e o reload por timer só roda se o service worker não
 * recarregar a página sozinho.
 */
export const UPDATE_CHECK_INTERVAL = 20 * 60 * 1000;
const RELOAD_FALLBACK_MS = 4000;

export function PwaUpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine !== false) void registration.update();
      };
      setInterval(check, UPDATE_CHECK_INTERVAL);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });

  // "Depois" tira o aviso de cima do conteúdo até a próxima abertura do app (S12).
  const [dismissed, setDismissed] = useState(false);

  if (!needRefresh || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-safe-22 lg:bottom-4 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-primary/30 bg-surface-container-high px-4 py-3 shadow-2xl"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
        system_update
      </span>
      <p className="m-0 min-w-0 flex-1 text-sm font-semibold text-on-surface">Nova versão disponível</p>
      <Button
        size="md"
        variant="primary"
        onClick={() => {
          // O `updateServiceWorker(true)` já recarrega quando o novo SW assume; o timer é só fallback.
          const fallback = window.setTimeout(() => window.location.reload(), RELOAD_FALLBACK_MS);
          updateServiceWorker(true).catch(() => {
            window.clearTimeout(fallback);
            window.location.reload();
          });
        }}
      >
        Atualizar
      </Button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Atualizar depois"
        title="Depois"
        className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-on-surface/8 hover:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-xl">close</span>
      </button>
    </div>
  );
}
