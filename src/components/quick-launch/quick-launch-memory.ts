import { userScopedStorageKey, type StorageScopeUser } from '../../shared/user-scoped-storage';

export const QUICK_LAUNCH_MEMORY_PREFIX = 'quick-launch-last';

/** Últimas escolhas do lançamento rápido, por tipo (S1): evita reescolher pagador e forma a cada conta. */
export type QuickLaunchMemory = {
  membroId?: string;
  formaPagamentoId?: string;
  cartaoId?: string;
  contaBancariaLiquidacaoId?: string;
};

function key(user: StorageScopeUser | null | undefined, tipo: string) {
  return userScopedStorageKey(QUICK_LAUNCH_MEMORY_PREFIX, user, tipo);
}

export function readQuickLaunchMemory(user: StorageScopeUser | null | undefined, tipo: string): QuickLaunchMemory {
  const storageKey = key(user, tipo);
  if (!storageKey) return {};
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as QuickLaunchMemory) : {};
  } catch {
    return {};
  }
}

export function writeQuickLaunchMemory(user: StorageScopeUser | null | undefined, tipo: string, memory: QuickLaunchMemory): void {
  const storageKey = key(user, tipo);
  if (!storageKey) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(memory));
  } catch {
    // localStorage cheio ou indisponível: só perde a conveniência.
  }
}
