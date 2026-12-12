import { userStorageScope, type StorageScopeUser } from './user-scoped-storage';

const PREFIX = 'agente-chat:';
/** Chaves fixas usadas antes do escopo por usuário/espaço — o dono é desconhecido, então só são apagadas. */
const LEGACY_KEYS = ['agente-chat-mensagens', 'agente-chat-conversaId'];

export type AgenteChatStorageKeys = { mensagens: string; conversaId: string };

/** Chaves do histórico do chat para o usuário e o espaço (workspace/família) ativos; null sem sessão. */
export function agenteChatStorageKeys(user: StorageScopeUser | null | undefined): AgenteChatStorageKeys | null {
  const scope = userStorageScope(user);
  if (!scope) return null;
  return {
    mensagens: `${PREFIX}${scope}:mensagens`,
    conversaId: `${PREFIX}${scope}:conversaId`
  };
}

export function clearLegacyAgenteChatStorage(): void {
  try {
    LEGACY_KEYS.forEach((key) => window.localStorage.removeItem(key));
  } catch { /* storage indisponível */ }
}

/** Remove o histórico do chat de todos os usuários deste navegador (logout / sessão encerrada). */
export function clearAgenteChatStorage(): void {
  clearLegacyAgenteChatStorage();
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => window.localStorage.removeItem(key));
  } catch { /* storage indisponível */ }
}
