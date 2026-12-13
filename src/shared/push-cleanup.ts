/**
 * Cancela a inscrição de push deste navegador (R2-FE-43).
 *
 * Chamado no logout: sem isso, em aparelho compartilhado os alertas financeiros de quem saiu
 * continuariam chegando e a próxima pessoa a entrar reaproveitaria o mesmo endpoint. Cancelar no
 * navegador invalida o endpoint no serviço de push; o servidor desativa o registro ao receber
 * 404/410 na próxima tentativa de envio. Nunca lança: o logout não pode depender disso.
 */
export async function cancelarPushDoAparelho(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return false;
    return await subscription.unsubscribe();
  } catch {
    return false;
  }
}
