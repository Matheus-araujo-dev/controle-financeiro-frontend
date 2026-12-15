import { create } from 'zustand';
import type { AppNotification, AppNotificationLevel } from '../types/notification';

/** Quantos avisos ficam na tela ao mesmo tempo; os mais antigos saem para dar lugar. */
export const MAX_VISIBLE_NOTIFICATIONS = 4;
/** Janela em que um erro/alerta idêntico não é repetido (R2-FE-07). */
export const DUPLICATE_WINDOW_MS = 5000;

type NotificationState = {
  /** Avisos visíveis, do mais antigo ao mais novo. */
  queue: AppNotification[];
  push: (notification: Omit<AppNotification, 'id'>) => void;
  shift: () => void;
  dismiss: (id: string) => void;
  clear: () => void;
};

const lastShownAt = new Map<string, number>();

export const useNotificationStore = create<NotificationState>((set) => ({
  queue: [],
  push: (notification) =>
    set((state) => ({
      queue: [...state.queue, { ...notification, id: crypto.randomUUID() }].slice(-MAX_VISIBLE_NOTIFICATIONS)
    })),
  shift: () => set((state) => ({ queue: state.queue.slice(1) })),
  dismiss: (id) => set((state) => ({ queue: state.queue.filter((item) => item.id !== id) })),
  clear: () => {
    lastShownAt.clear();
    set({ queue: [] });
  }
}));

/**
 * Mostra um aviso. Iguais não se acumulam: enquanto um está na tela o repetido é ignorado, e
 * erros/alertas idênticos também são ignorados por alguns segundos depois de exibidos — com a API
 * fora, cada consulta (e cada nova tentativa do react-query) gerava o mesmo toast de novo.
 */
export function notify(level: AppNotificationLevel, title: string, description?: string) {
  const { queue, push } = useNotificationStore.getState();
  if (queue.some((n) => n.level === level && n.title === title && n.description === description)) return;

  if (level === 'error' || level === 'warning') {
    const key = `${level}|${title}|${description ?? ''}`;
    const now = Date.now();
    const last = lastShownAt.get(key);
    if (last !== undefined && now - last < DUPLICATE_WINDOW_MS) return;
    lastShownAt.set(key, now);
    // O mapa não cresce sem limite: entradas fora da janela saem.
    for (const [entry, shownAt] of lastShownAt) {
      if (now - shownAt >= DUPLICATE_WINDOW_MS) lastShownAt.delete(entry);
    }
  }

  push({ level, title, description });
}

/** Aviso com ação (ex.: "Desfazer"), que fica na tela pela duração informada. */
export function notifyWithAction(
  level: AppNotificationLevel,
  title: string,
  action: { label: string; onClick: () => void },
  options: { description?: string; durationMs?: number } = {}
) {
  useNotificationStore.getState().push({ level, title, description: options.description, action, durationMs: options.durationMs });
}
