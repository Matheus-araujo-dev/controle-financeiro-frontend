import { userScopedStorageKey, type StorageScopeUser } from '../../shared/user-scoped-storage';

export const LIQUIDACAO_MEMORY_PREFIX = 'liquidacao-last';

/** Última conta bancária e forma usadas para liquidar, por usuário, espaço e tipo (S4). */
export type LiquidacaoMemory = {
  contaBancariaId?: string;
  /** Forma escolhida na liquidação em lote; vazio = manter a de cada conta. */
  formaPagamentoId?: string;
};

export function readLiquidacaoMemory(user: StorageScopeUser | null | undefined, tipo: string): LiquidacaoMemory {
  const key = userScopedStorageKey(LIQUIDACAO_MEMORY_PREFIX, user, tipo);
  if (!key) return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return parsed && typeof parsed === 'object' ? (parsed as LiquidacaoMemory) : {};
  } catch {
    return {};
  }
}

export function writeLiquidacaoMemory(user: StorageScopeUser | null | undefined, tipo: string, memory: LiquidacaoMemory): void {
  const key = userScopedStorageKey(LIQUIDACAO_MEMORY_PREFIX, user, tipo);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(memory));
  } catch {
    // localStorage cheio ou indisponível: só perde a conveniência.
  }
}
