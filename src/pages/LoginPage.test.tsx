import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { useAuthStore } from '../store/auth-store';

describe('LoginPage', () => {
  afterEach(() => {
    useAuthStore.setState({
      mode: 'development',
      currentUser: null
    });
    window.localStorage.clear();
    sessionStorage.clear();
    vi.unstubAllEnvs();
  });

  it('renders dev mode form by default', () => {
    useAuthStore.setState({ mode: 'development', currentUser: null });
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByLabelText('Usuário técnico')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('shows JWT warning when mode is jwt', () => {
    useAuthStore.setState({ mode: 'jwt', currentUser: null });
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Modo JWT ativo')).toBeInTheDocument();
  });

  it('shows Google login button when mode is google', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id');
    useAuthStore.setState({ mode: 'google', currentUser: null });
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: /Entrar com Google/i })).toBeInTheDocument();
  });

  it('redirects to /dashboard when no from state', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({ mode: 'development', currentUser: null });
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    );
    await user.clear(screen.getByLabelText('Usuário técnico'));
    await user.type(screen.getByLabelText('Usuário técnico'), 'user1');
    await user.clear(screen.getByLabelText('Nome de exibição'));
    await user.type(screen.getByLabelText('Nome de exibição'), 'User One');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });

  it('redirects to /dashboard when from is /login', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({ mode: 'development', currentUser: null });
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/login' } }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>Dashboard fallback</div>} />
        </Routes>
      </MemoryRouter>
    );
    await user.clear(screen.getByLabelText('Usuário técnico'));
    await user.type(screen.getByLabelText('Usuário técnico'), 'user2');
    await user.clear(screen.getByLabelText('Nome de exibição'));
    await user.type(screen.getByLabelText('Nome de exibição'), 'User Two');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Dashboard fallback')).toBeInTheDocument();
  });

  it('shows description for google mode', () => {
    useAuthStore.setState({ mode: 'google', currentUser: null });
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Entre com sua conta Google/)).toBeInTheDocument();
  });

  it('shows description for dev mode', () => {
    useAuthStore.setState({ mode: 'development', currentUser: null });
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Ambiente local/)).toBeInTheDocument();
  });

  it('stores the session and redirects to the requested route', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({
      mode: 'development',
      currentUser: null
    });

    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/dashboard' } }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>Dashboard aberto</div>} />
        </Routes>
      </MemoryRouter>
    );

    await user.clear(screen.getByLabelText('Usuário técnico'));
    await user.type(screen.getByLabelText('Usuário técnico'), 'usuario');
    await user.clear(screen.getByLabelText('Nome de exibição'));
    await user.type(screen.getByLabelText('Nome de exibição'), 'Usuário');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Dashboard aberto')).toBeInTheDocument();
    expect(useAuthStore.getState().currentUser).toEqual({
      userId: 'usuario',
      displayName: 'Usuário'
    });
  });

  it('R2-FE-22: com sessão ativa redireciona para o destino em vez de mostrar o botão de entrar', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id');
    useAuthStore.setState({ mode: 'google', currentUser: { userId: 'u1', displayName: 'Ana' }, token: 'jwt' });
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/contas-pagar?status=VENCIDA' } }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/contas-pagar" element={<div>Contas a pagar</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Contas a pagar')).toBeInTheDocument();
    useAuthStore.setState({ token: null });
  });

  it('R2-FE-22: destino guardado para o login Google mantém a query string', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id');
    useAuthStore.setState({ mode: 'google', currentUser: null, token: null });
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, href: '' } });
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/dashboard?lancar=pagar' } }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: /Entrar com Google/i }));
    expect(sessionStorage.getItem('google_redirect_from')).toBe('/dashboard?lancar=pagar');
    Object.defineProperty(window, 'location', { configurable: true, value: original });
  });

  it('R2-FE-31: o formulário local não traz nome de pessoa como padrão', () => {
    useAuthStore.setState({ mode: 'development', currentUser: null });
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.getByLabelText('Usuário técnico')).not.toHaveValue('matheus');
    expect(document.body.innerHTML.toLowerCase()).not.toContain('matheus');
  });

  it('valida os campos do login local antes de entrar', async () => {
    useAuthStore.setState({ mode: 'development', currentUser: null });
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await userEvent.clear(screen.getByLabelText('Usuário técnico'));
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o usuário técnico.')).toBeInTheDocument();
    expect(useAuthStore.getState().currentUser).toBeNull();
  });
});
