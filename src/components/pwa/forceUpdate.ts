const RELOAD_FALLBACK_MS = 4000;

/**
 * Aplica a nova versão de forma garantida: manda SKIP_WAITING direto ao SW em espera e recarrega
 * quando ele assume. Se em RELOAD_FALLBACK_MS nada mudar (SW travado, iOS standalone etc.),
 * desregistra os workers e limpa os caches antes de recarregar — o próximo load já baixa tudo novo.
 */
export async function forceUpdate(updateServiceWorker: (reload?: boolean) => Promise<void>) {
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };
  sw?.addEventListener('controllerchange', reload);

  const hardReset = async () => {
    try {
      const regs = (await sw?.getRegistrations()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } finally {
      reload();
    }
  };
  window.setTimeout(() => void hardReset(), RELOAD_FALLBACK_MS);

  try {
    const reg = await sw?.getRegistration();
    reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    await updateServiceWorker(true);
  } catch {
    await hardReset();
  }
}
