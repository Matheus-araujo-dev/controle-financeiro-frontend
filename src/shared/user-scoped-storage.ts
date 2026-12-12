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

/**
 * Remove de `storage` as chaves que começam com `{prefixo}:` (inclui as antigas sem escopo).
 * `shouldRemove` restringe quais delas saem.
 */
export function removeStorageKeysWithPrefix(
  getStorage: () => Storage,
  prefix: string,
  shouldRemove: (key: string) => boolean = () => true
): void {
  try {
    const storage = getStorage();
    Object.keys(storage)
      .filter((key) => key.startsWith(`${prefix}:`) && shouldRemove(key))
      .forEach((key) => storage.removeItem(key));
  } catch { /* storage indisponível */ }
}

export const PERSISTED_FILTERS_PREFIX = 'filters';
export const SAVED_VIEWS_PREFIX = 'saved-views';

/** Chave de visão salva no formato antigo `saved-views:{userId}:{módulo}`, sem o espaço. */
function isLegacySavedViewsKey(key: string): boolean {
  return key.split(':').length === 3;
}

/**
 * No logout: apaga os filtros de listagem (sessionStorage) de todos os usuários e as
 * visões salvas no formato antigo sem espaço. As visões no formato
 * `saved-views:{userId}:{espaço}:{módulo}` são preferências do usuário, já isoladas
 * por usuário e espaço, e continuam disponíveis no próximo login.
 */
export function clearPersistedFiltersAndViews(): void {
  removeStorageKeysWithPrefix(() => window.sessionStorage, PERSISTED_FILTERS_PREFIX);
  removeStorageKeysWithPrefix(() => window.localStorage, SAVED_VIEWS_PREFIX, isLegacySavedViewsKey);
}
