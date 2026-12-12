import { useCallback, useMemo, useState } from 'react';
import { useAuthStore } from '../store/auth-store';
import { PERSISTED_FILTERS_PREFIX, userScopedStorageKey } from '../shared/user-scoped-storage';

const PAGING_KEYS = new Set(['page', 'pageSize', 'sortBy', 'sortDirection']);

function readStorage<T>(key: string | null): T | null {
  if (!key) return null;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStorage<T>(key: string | null, value: T): void {
  if (!key) return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sessionStorage indisponível (modo privado com armazenamento cheio, etc.)
  }
}

/** `filters:faturas` → `faturas` (o prefixo é recolocado já com o escopo). */
function filterName(storageKey: string): string {
  const prefix = `${PERSISTED_FILTERS_PREFIX}:`;
  return storageKey.startsWith(prefix) ? storageKey.slice(prefix.length) : storageKey;
}

/**
 * Filtros de listagem persistidos no sessionStorage, com chave escopada por usuário e espaço
 * (`filters:{userId}:{espaço}:{nome}`, SEG-01). Sem sessão, ficam só em memória.
 */
export function usePersistedFilters<T extends object>(
  baseStorageKey: string,
  defaultFilters: T,
  urlOverrides?: Partial<T>
): {
  filters: T;
  setFilters: (update: T | ((prev: T) => T)) => void;
  clearFilters: () => void;
  isModified: boolean;
  activeCount: number;
} {
  const storageKey = useAuthStore((s) =>
    userScopedStorageKey(PERSISTED_FILTERS_PREFIX, s.currentUser, filterName(baseStorageKey))
  );
  const [prevStorageKey, setPrevStorageKey] = useState(storageKey);
  const [filters, _setFilters] = useState<T>(() => {
    const persisted = readStorage<T>(storageKey);
    const base = persisted ?? defaultFilters;
    if (!urlOverrides) return base;
    const merged = { ...base };
    for (const [k, v] of Object.entries(urlOverrides)) {
      if (v !== undefined && v !== null) {
        (merged as Record<string, unknown>)[k] = v;
      }
    }
    return merged;
  });

  if (prevStorageKey !== storageKey) {
    setPrevStorageKey(storageKey);
    const persisted = readStorage<T>(storageKey);
    _setFilters(persisted ?? defaultFilters);
  }

  const setFilters = useCallback(
    (update: T | ((prev: T) => T)) => {
      _setFilters((prev) => {
        const next = typeof update === 'function' ? (update as (p: T) => T)(prev) : update;
        writeStorage(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  const clearFilters = useCallback(() => {
    _setFilters(defaultFilters);
    writeStorage(storageKey, defaultFilters);
  }, [defaultFilters, storageKey]);

  // Filtros que diferem do padrão (sem paginação/ordenação): alimenta "Limpar" e o contador do mobile.
  const activeCount = useMemo(() => {
    let count = 0;
    for (const [k, v] of Object.entries(filters)) {
      if (PAGING_KEYS.has(k)) continue;
      const def = (defaultFilters as Record<string, unknown>)[k];
      if (JSON.stringify(v) !== JSON.stringify(def)) count += 1;
    }
    return count;
  }, [filters, defaultFilters]);
  const isModified = activeCount > 0;

  return { filters, setFilters, clearFilters, isModified, activeCount };
}
