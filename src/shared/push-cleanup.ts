/**
 * Cancela a inscrição de push deste navegador (R2-FE-43).
 *
 * Chamado no logout: sem isso, em aparelho compartilhado os alertas financeiros de quem saiu
 * continuariam chegando e a próxima pessoa a entrar reaproveitaria o mesmo endpoint.
 *
 * `removerNoServidor` recebe o endpoint da inscrição e apaga o registro dela na API antes de o
 * navegador cancelar (depois do cancelamento o endpoint não pode mais ser lido). Sem ele, ou se a
 * chamada falhar, o servidor só desativa o registro ao receber 404/410 no envio seguinte.
 * Nunca lança: o logout não pode depender disso.
 */
export async function cancelarPushDoAparelho(removerNoServidor?: (endpoint: string) => Promise<unknown>): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return false;
    if (removerNoServidor && subscription.endpoint) {
      try {
        await removerNoServidor(subscription.endpoint);
      } catch { /* o cancelamento no navegador segue mesmo assim */ }
    }
    return await subscription.unsubscribe();
  } catch {
    return false;
  }
}
