import { useSyncExternalStore } from 'react';

/** Evento `beforeinstallprompt` (Chromium); não faz parte dos tipos padrão do DOM. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferred: InstallPromptEvent | null = null;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/**
 * Guarda o convite de instalação do navegador para oferecê-lo no menu da conta (S12). Precisa
 * ser chamado cedo (em `main.tsx`): o evento dispara uma vez, antes de o shell carregar.
 */
export function startInstallPromptCapture(target: Window = window) {
  if (started) return;
  started = true;
  target.addEventListener('beforeinstallprompt', (event) => {
    // Sem isto o Chrome mostra o próprio banner, fora do contexto do app.
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    emit();
  });
  target.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

async function promptInstall() {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  emit();
  try {
    await event.prompt();
    return (await event.userChoice)?.outcome === 'accepted';
  } catch {
    return false;
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useInstallPrompt() {
  const available = useSyncExternalStore(subscribe, () => deferred !== null, () => false);
  return { available, prompt: promptInstall };
}

/** Só para testes. */
export function resetInstallPromptForTests() {
  deferred = null;
  started = false;
  emit();
}
