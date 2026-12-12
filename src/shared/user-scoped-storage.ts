/**
 * Chaves de storage escopadas por usuário e espaço (workspace/família), no formato
 * `{prefixo}:{userId}:{espaço}:{nome}` — o mesmo padrão do histórico do chat
 * (`agente-chat-storage.ts`). Assim, dados persistidos no navegador não vazam entre
 * usuários nem são reaplicados em outro espaço; `clearSession` apaga tudo por prefixo.
 */
export type StorageScopeUser = {
  userId: string;
  workspace?: { id: string } | null;
  familia?: { id: string } | null;
};

/** `{userId}:{espaço}` do usuário logado; null sem sessão. */
export function userStorageScope(user: StorageScopeUser | null | undefined): string | null {
  if (!user?.userId) return null;
  return `${user.userId}:${user.workspace?.id ?? user.familia?.id ?? 'sem-espaco'}`;
}

/** Chave `{prefixo}:{userId}:{espaço}:{nome}`; null sem sessão. */
export function userScopedStorageKey(
  prefix: string,
  user: StorageScopeUser | null | undefined,
  name: string
): string | null {
  const scope = userStorageScope(user);
  return scope ? `${prefix}:${scope}:${name}` : null;
}

/** Remove de `storage` todas as chaves que começam com `{prefixo}:` (inclui as antigas sem escopo). */
export function removeStorageKeysWithPrefix(getStorage: () => Storage, prefix: string): void {
  try {
    const storage = getStorage();
    Object.keys(storage)
      .filter((key) => key.startsWith(`${prefix}:`))
      .forEach((key) => storage.removeItem(key));
  } catch { /* storage indisponível */ }
}

export const PERSISTED_FILTERS_PREFIX = 'filters';
export const SAVED_VIEWS_PREFIX = 'saved-views';

/** Filtros de listagem (sessionStorage) e visões salvas (localStorage) de todos os usuários deste navegador. */
export function clearPersistedFiltersAndViews(): void {
  removeStorageKeysWithPrefix(() => window.sessionStorage, PERSISTED_FILTERS_PREFIX);
  removeStorageKeysWithPrefix(() => window.localStorage, SAVED_VIEWS_PREFIX);
}
