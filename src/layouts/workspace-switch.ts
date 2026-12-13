import { notify } from '../store/notification-store';

const FLASH_KEY = 'shell-flash-message';

/**
 * Mensagem que precisa sobreviver a um `window.location.reload()` (UX-W-13): a troca de
 * espaço recarrega a página para limpar todo o estado, e o toast disparado antes do reload
 * era destruído. Guardamos em sessionStorage e mostramos no próximo carregamento do shell.
 */
export function setFlashMessage(title: string) {
  try {
    sessionStorage.setItem(FLASH_KEY, title);
  } catch {
    /* sem storage: a troca acontece sem a confirmação */
  }
}

export function showPendingFlashMessage() {
  try {
    const title = sessionStorage.getItem(FLASH_KEY);
    if (!title) return;
    sessionStorage.removeItem(FLASH_KEY);
    notify('success', title);
  } catch {
    /* ignora */
  }
}

/** Navegação com recarga completa (limpa caches/estado do espaço anterior). */
export function reloadInto(path: string) {
  window.location.assign(path);
}
