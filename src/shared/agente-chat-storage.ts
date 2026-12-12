const PREFIX = 'agente-chat:';
/** Chaves fixas usadas antes do escopo por usuário/espaço — o dono é desconhecido, então só são apagadas. */
const LEGACY_KEYS = ['agente-chat-mensagens', 'agente-chat-conversaId'];

export type AgenteChatStorageKeys = { mensagens: string; conversaId: string };

type ChatScope = { userId: string; workspace?: { id: string } | null; familia?: { id: string } | null };

/** Chaves do histórico do chat para o usuário e o espaço (workspace/família) ativos; null sem sessão. */
export function agenteChatStorageKeys(user: ChatScope | null | undefined): AgenteChatStorageKeys | null {
  if (!user?.userId) return null;
  const scope = `${user.userId}:${user.workspace?.id ?? user.familia?.id ?? 'sem-espaco'}`;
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
