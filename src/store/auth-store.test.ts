import { act, renderHook } from '@testing-library/react';
import { isLogoutPendente, markLogoutPendente, useAuthMode, useAuthStore, useCurrentUser, useIsAuthenticated, useWorkspaceAtual } from './auth-store';

describe('useAuthStore', () => {
  afterEach(() => {
    useAuthStore.setState({
      currentUser: null,
      token: null
    });
    window.localStorage.clear();
  });

  it('stores the signed in user', () => {
    useAuthStore.getState().signIn({
      userId: 'codex-user',
      displayName: 'Codex'
    });

    expect(useAuthStore.getState().currentUser).toEqual({
      userId: 'codex-user',
      displayName: 'Codex'
    });
  });

  it('clears the session', () => {
    useAuthStore.setState({
      currentUser: {
        userId: 'codex-user',
        displayName: 'Codex'
      }
    });

    useAuthStore.getState().clearSession();

    expect(useAuthStore.getState().currentUser).toBeNull();
  });

  it('apaga o histórico do chat do agente ao encerrar a sessão', () => {
    useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
    window.localStorage.setItem('agente-chat:u1:w1:mensagens', '[{"papel":"assistant","conteudo":"saldo"}]');
    window.localStorage.setItem('agente-chat:u1:w1:conversaId', '"c1"');
    window.localStorage.setItem('agente-chat-mensagens', '[]');

    useAuthStore.getState().clearSession();

    expect(Object.keys(window.localStorage).filter((key) => key.startsWith('agente-chat'))).toEqual([]);
  });

  it('apaga filtros persistidos e visões salvas antigas ao encerrar a sessão, mantendo as visões por usuário e espaço', () => {
    useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
    window.sessionStorage.setItem('filters:u1:w1:faturas', '{}');
    window.sessionStorage.setItem('filters:faturas', '{}');
    window.sessionStorage.setItem('google_redirect_from', '/dashboard');
    window.localStorage.setItem('saved-views:u1:w1:contas-pagar', '[]');
    window.localStorage.setItem('saved-views:u1:contas-pagar', '[]');
    window.localStorage.setItem('sidebar-collapsed', 'true');

    useAuthStore.getState().clearSession();

    expect(Object.keys(window.sessionStorage)).toEqual(['google_redirect_from']);
    expect(Object.keys(window.localStorage).filter((key) => key !== 'controle-financeiro-auth').sort()).toEqual([
      'saved-views:u1:w1:contas-pagar',
      'sidebar-collapsed',
    ]);
    window.localStorage.removeItem('saved-views:u1:w1:contas-pagar');
    window.sessionStorage.clear();
  });

  it('applies token responses to the auth session', () => {
    useAuthStore.getState().applyTokenResponse({
      accessToken: 'access-token',
      expiresAtUtc: '2026-06-21T12:00:00Z',
      refreshToken: 'refresh-token',
      usuario: {
        id: 'u1',
        nome: 'Usuario Teste',
        email: 'u1@example.com',
        avatarUrl: null,
        workspace: {
          id: 'fam1',
          nome: 'Familia Teste',
          papel: 'Administrador'
        },
        familia: {
          id: 'fam1',
          nome: 'Familia Teste',
          papel: 'Administrador'
        }
      }
    });

    expect(useAuthStore.getState()).toMatchObject({
      token: 'access-token',
      currentUser: {
        userId: 'u1',
        displayName: 'Usuario Teste',
        email: 'u1@example.com',
        avatarUrl: null,
        familia: {
          id: 'fam1',
          nome: 'Familia Teste',
          papel: 'Administrador'
        }
      }
    });
  });

  it('updates the token independently', () => {
    useAuthStore.setState({ token: 'manual-token' });

    expect(useAuthStore.getState()).toMatchObject({ token: 'manual-token' });
  });

  it('exposes auth selector hooks', () => {
    // Fixa o mode explicitamente: o default varia por ambiente (VITE_AUTH_MODE / .env.local),
    // entao nao dependemos dele para manter o teste deterministico no CI.
    useAuthStore.setState({ mode: 'development' });
    const mode = renderHook(() => useAuthMode());
    const currentUser = renderHook(() => useCurrentUser());
    const authenticated = renderHook(() => useIsAuthenticated());
    const familia = renderHook(() => useWorkspaceAtual());

    expect(mode.result.current).toBe('development');
    expect(currentUser.result.current).toBeNull();
    expect(authenticated.result.current).toBe(false);
    expect(familia.result.current).toBeNull();

    act(() => {
      useAuthStore.getState().signIn({
        userId: 'u2',
        displayName: 'Usuario Dois',
        familia: {
          id: 'fam2',
          nome: 'Familia Dois',
          papel: 'Membro'
        }
      });
    });

    expect(mode.result.current).toBe('development');
    expect(currentUser.result.current?.displayName).toBe('Usuario Dois');
    expect(authenticated.result.current).toBe(true);
    expect(familia.result.current).toEqual({
      id: 'fam2',
      nome: 'Familia Dois',
      papel: 'Membro'
    });
  });
});

it('supports workspace-only and legacy family-only token responses', () => {
  const usuario = { id: 'fallback', nome: 'Fallback', email: 'fallback@example.com', avatarUrl: null };
  const workspace = { id: 'workspace', nome: 'Workspace', papel: 'Membro' };
  useAuthStore.getState().applyTokenResponse({ accessToken: 'one', expiresAtUtc: '', usuario: { ...usuario, workspace } });
  expect(useAuthStore.getState().currentUser?.familia).toEqual(workspace);
  useAuthStore.getState().applyTokenResponse({ accessToken: 'two', expiresAtUtc: '', usuario: { ...usuario, familia: workspace } });
  expect(useAuthStore.getState().currentUser?.workspace).toEqual(workspace);
  useAuthStore.getState().applyTokenResponse({ accessToken: 'three', expiresAtUtc: '', usuario });
  expect(useAuthStore.getState().currentUser?.workspace).toBeNull();
  useAuthStore.getState().clearSession();
});

it('um novo login apaga a marca de logout não confirmado', () => {
  markLogoutPendente();
  expect(isLogoutPendente()).toBe(true);
  useAuthStore.getState().applyTokenResponse({
    accessToken: 't',
    usuario: { id: 'u', nome: 'U', email: 'u@x', avatarUrl: null, workspace: null, familia: null }
  } as never);
  expect(isLogoutPendente()).toBe(false);
});
