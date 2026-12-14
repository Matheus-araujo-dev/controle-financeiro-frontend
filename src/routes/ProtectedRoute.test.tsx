import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { markLogoutPendente, useAuthStore } from '../store/auth-store';
import { refreshSession } from '../services/http/auth-api';
import type { AuthTokenResponse } from '../types/auth';

vi.mock('../services/http/auth-api', () => ({
  refreshSession: vi.fn()
}));

const mockedRefresh = vi.mocked(refreshSession);

function renderProtected() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <div>Conteúdo protegido</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Tela de login</div>} />
      </Routes>
    </MemoryRouter>
  );
}

const tokenResponse: AuthTokenResponse = {
  accessToken: 'jwt-valido',
  refreshToken: '',
  usuario: {
    id: 'user-1',
    nome: 'Usuário',
    email: 'user@example.com',
    avatarUrl: null,
    workspace: null,
    familia: null
  }
} as unknown as AuthTokenResponse;

describe('ProtectedRoute', () => {
  afterEach(() => {
    useAuthStore.setState({
      mode: 'development',
      currentUser: null,
      token: null
    });
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders children when auth is disabled', () => {
    useAuthStore.setState({ mode: 'disabled', currentUser: null, token: null });

    renderProtected();

    expect(screen.getByText('Conteúdo protegido')).toBeInTheDocument();
  });

  it('redirects to login in development mode without a session', async () => {
    useAuthStore.setState({ mode: 'development', currentUser: null, token: null });

    renderProtected();

    expect(await screen.findByText('Tela de login')).toBeInTheDocument();
  });

  it('renders children in google mode when a backend token is present', () => {
    useAuthStore.setState({ mode: 'google', currentUser: null, token: 'jwt-valido' });

    renderProtected();

    expect(screen.getByText('Conteúdo protegido')).toBeInTheDocument();
    expect(mockedRefresh).not.toHaveBeenCalled();
  });

  it('does NOT render protected screens in google mode when the backend session is invalid', async () => {
    // Mesmo com um currentUser injetado (ex.: localStorage adulterado), sem token válido
    // do backend nenhuma tela protegida pode aparecer.
    useAuthStore.setState({
      mode: 'google',
      currentUser: { userId: 'injetado', displayName: 'Falso' } as never,
      token: null
    });
    mockedRefresh.mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { response: { status: 401 } }));

    renderProtected();

    expect(await screen.findByText('Tela de login')).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo protegido')).not.toBeInTheDocument();
  });

  it('keeps the session and offers a retry when the silent refresh fails for lack of connection', async () => {
    useAuthStore.setState({
      mode: 'google',
      currentUser: { userId: 'user-1', displayName: 'Usuário' } as never,
      token: null
    });
    mockedRefresh.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }));
    mockedRefresh.mockResolvedValueOnce(tokenResponse);

    renderProtected();

    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(screen.queryByText('Tela de login')).not.toBeInTheDocument();
    expect(screen.queryByText('Conteúdo protegido')).not.toBeInTheDocument();
    expect(useAuthStore.getState().currentUser?.userId).toBe('user-1');

    fireEvent.click(retry);

    expect(await screen.findByText('Conteúdo protegido')).toBeInTheDocument();
  });

  it('renders children in google mode after a successful silent refresh', async () => {
    useAuthStore.setState({ mode: 'google', currentUser: null, token: null });
    mockedRefresh.mockResolvedValueOnce(tokenResponse);

    renderProtected();

    expect(await screen.findByText('Conteúdo protegido')).toBeInTheDocument();
  });

  it('não renova a sessão pelo cookie depois de um logout que o servidor não confirmou', async () => {
    useAuthStore.setState({ mode: 'google', currentUser: null, token: null });
    markLogoutPendente();
    mockedRefresh.mockResolvedValueOnce(tokenResponse);

    renderProtected();

    expect(await screen.findByText('Tela de login')).toBeInTheDocument();
    expect(mockedRefresh).not.toHaveBeenCalled();
  });

  it('R2-FE-22: guarda o destino com query string e hash para depois do login', () => {
    useAuthStore.setState({ mode: 'development', currentUser: null, token: null });
    function LoginProbe() {
      const state = useLocation().state as { from?: string } | null;
      return <div>destino: {state?.from}</div>;
    }
    render(
      <MemoryRouter initialEntries={['/contas-pagar?status=VENCIDA#topo']}>
        <Routes>
          <Route path="/contas-pagar" element={<ProtectedRoute><div>protegido</div></ProtectedRoute>} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('destino: /contas-pagar?status=VENCIDA#topo')).toBeInTheDocument();
  });

  it('enquanto confirma a sessão mostra um carregador com rótulo acessível', () => {
    useAuthStore.setState({ mode: 'google', currentUser: null, token: null });
    mockedRefresh.mockReturnValue(new Promise(() => undefined));
    renderProtected();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  });
});
