import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthMode, AuthTokenResponse, AuthUser } from '../types/auth';
import { clearAgenteChatStorage } from '../shared/agente-chat-storage';
import { clearPersistedFiltersAndViews } from '../shared/user-scoped-storage';

type AuthState = {
  /** Modo de autenticação — imutável após inicialização (definido no build-time). */
  readonly mode: AuthMode;
  currentUser: AuthUser | null;
  token: string | null;
  signIn: (user: AuthUser) => void;
  applyTokenResponse: (response: AuthTokenResponse) => void;
  clearSession: () => void;
};

// Fail-safe: sem VITE_AUTH_MODE explícito, assume 'google' (nunca o bypass de desenvolvimento).
// O modo 'development' faz o front enviar o header X-Debug-User e exibe um login local sem
// verificação — útil apenas em máquina de dev. Em builds de produção ele é PROIBIDO: mesmo que
// configurado por engano, é coagido para 'google', de modo que o bundle publicado nunca exponha
// o login de desenvolvimento. (A barreira real de segurança é o backend, que sob Auth:Mode=SelfJwt
// ignora o X-Debug-User; isto é defesa em profundidade.)
const configuredMode = (import.meta.env.VITE_AUTH_MODE as AuthMode | undefined) ?? 'google';
const initialMode: AuthMode =
  import.meta.env.PROD && configuredMode === 'development' ? 'google' : configuredMode;

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      mode: initialMode,
      currentUser: null,
      token: null,
      signIn: (currentUser) => set({ currentUser }),
      applyTokenResponse: (response) => {
        clearLogoutPendente();
        const workspace = response.usuario.workspace ?? response.usuario.familia ?? null;
        const familia = response.usuario.familia ?? response.usuario.workspace ?? null;

        set({
          token: response.accessToken,
          currentUser: {
            userId: response.usuario.id,
            displayName: response.usuario.nome,
            email: response.usuario.email,
            avatarUrl: response.usuario.avatarUrl,
            workspace,
            familia
          }
        });
      },
      clearSession: () => {
        // Conversa com dados financeiros não pode sobreviver ao logout num navegador compartilhado.
        clearAgenteChatStorage();
        // Filtros e visões salvas carregam IDs e buscas do usuário/espaço (SEG-01).
        clearPersistedFiltersAndViews();
        set({ currentUser: null, token: null });
      }
    }),
    {
      name: 'controle-financeiro-auth',
      partialize: (state) => ({
        currentUser: state.currentUser
      })
    }
  )
);

/**
 * Logout que o servidor não confirmou (403 de origem recusada — SEG-37 —, rede, 5xx): o cookie
 * HttpOnly do refresh token pode seguir válido, e a renovação silenciosa do ProtectedRoute
 * devolveria a sessão a quem acabou de sair. A marca vale até o próximo login.
 */
const LOGOUT_PENDENTE_KEY = 'controle-financeiro-logout-pendente';

export function markLogoutPendente() {
  try { localStorage.setItem(LOGOUT_PENDENTE_KEY, '1'); } catch { /* armazenamento indisponível */ }
}

export function clearLogoutPendente() {
  try { localStorage.removeItem(LOGOUT_PENDENTE_KEY); } catch { /* armazenamento indisponível */ }
}

export function isLogoutPendente(): boolean {
  try { return localStorage.getItem(LOGOUT_PENDENTE_KEY) === '1'; } catch { return false; }
}

export const useAuthMode = () => useAuthStore((state) => state.mode);
export const useCurrentUser = () => useAuthStore((state) => state.currentUser);
export const useIsAuthenticated = () => useAuthStore((state) => !!state.currentUser);
export const useWorkspaceAtual = () => useAuthStore((state) => state.currentUser?.workspace ?? state.currentUser?.familia ?? null);

// Changes only at identity/workspace boundaries, never during normal token renewal.
let sessionRevision = 0;
const sessionIdentity = (user: AuthUser | null) => JSON.stringify([user?.userId, user?.workspace?.id ?? user?.familia?.id]);
useAuthStore.subscribe((state, previous) => {
  if (sessionIdentity(state.currentUser) !== sessionIdentity(previous.currentUser)) sessionRevision += 1;
});
export const getSessionRevision = () => sessionRevision;
