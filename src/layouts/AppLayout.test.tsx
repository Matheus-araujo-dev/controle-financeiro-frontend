import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppLayout } from './AppLayout';
import { useThemeStore } from '../store/theme-store';
import { isLogoutPendente, useAuthStore } from '../store/auth-store';

// ── Mock react-router-dom ───────────────────────────────────────────────────
const mockNavigate = vi.fn();
const mockLocation = { pathname: '/dashboard', search: '', hash: '', state: null, key: 'default' };

vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode; [k: string]: unknown }) => (
    <a href={to} {...props}>{children}</a>
  ),
  Outlet: () => <div data-testid="outlet" />,
  useLocation: vi.fn(() => mockLocation),
  useMatches: vi.fn(() => [{ handle: { title: 'Dashboard' }, id: 'root', data: null, params: {}, pathname: '/dashboard' }]),
  useNavigate: vi.fn(() => mockNavigate),
  matchRoutes: vi.fn(() => [])
}));

// ── Mock app-shell-store ────────────────────────────────────────────────────
const mockSetPageTitle = vi.fn();
vi.mock('../store/app-shell-store', () => ({
  useAppShellStore: vi.fn(() => ({
    pageTitle: 'Dashboard',
    setPageTitle: mockSetPageTitle
  }))
}));

// ── Mock auth API ───────────────────────────────────────────────────────────
const mockLogoutSession = vi.fn().mockResolvedValue(true);
const mockCancelarPush = vi.fn().mockResolvedValue(true);
vi.mock('../shared/push-cleanup', () => ({
  cancelarPushDoAparelho: (...args: unknown[]) => mockCancelarPush(...args)
}));
const mockRemoverDispositivo = vi.fn().mockResolvedValue(undefined);
vi.mock('../services/http/alertas-api', () => ({
  alertasApi: { push: { removerDispositivo: (...args: unknown[]) => mockRemoverDispositivo(...args) } }
}));
vi.mock('../services/http/auth-api', () => ({
  logoutSession: (...args: unknown[]) => mockLogoutSession(...args)
}));

// ── Mock familia API ────────────────────────────────────────────────────────
const mockListarParticipacoes = vi.fn().mockResolvedValue([
  { id: 'ws-1', nome: 'Família Araújo', meuPapel: 'Dono' }
]);
const mockSelecionarWorkspace = vi.fn().mockResolvedValue({
  sessao: {
    accessToken: 'new-token',
    usuario: {
      id: 'u-1',
      nome: 'Matheus',
      email: 'matheus@example.com',
      avatarUrl: null,
      workspace: { id: 'ws-2' },
      familia: { id: 'ws-2' }
    }
  }
});

const mockListarConvitesRecebidos = vi.fn().mockResolvedValue([]);
const mockAceitarConviteRecebido = vi.fn();

vi.mock('../features/familia/familia-api', () => ({
  listarMinhasParticipacoes: (...args: unknown[]) => mockListarParticipacoes(...args),
  selecionarWorkspace: (...args: unknown[]) => mockSelecionarWorkspace(...args),
  listarConvitesRecebidos: (...args: unknown[]) => mockListarConvitesRecebidos(...args),
  aceitarConviteRecebido: (...args: unknown[]) => mockAceitarConviteRecebido(...args)
}));

// ── Stub other dependencies ─────────────────────────────────────────────────
vi.mock('../store/notification-store', () => ({
  notify: vi.fn()
}));

vi.mock('../services/http/api-error', () => ({
  getApiErrorMessage: vi.fn((e: unknown) => String(e))
}));

vi.mock('../components/quick-launch/QuickLaunchButton', () => ({
  QuickLaunchButton: ({ children, className, autoOpen, autoOpenTipo, listenRequests }: { children?: React.ReactNode; className?: string; autoOpen?: boolean; autoOpenTipo?: string; listenRequests?: boolean }) => (
    <button
      type="button"
      data-testid="quick-launch"
      data-auto-open={String(Boolean(autoOpen))}
      data-auto-open-tipo={autoOpenTipo ?? ''}
      data-listen={String(Boolean(listenRequests))}
      className={className}
    >
      {children ?? 'Lançar'}
    </button>
  )
}));

vi.mock('../components/ui/Tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

vi.mock('../components/layout/PageHeaderActionsSlot', () => ({
  PageHeaderActionsSlotContext: React.createContext<HTMLElement | null>(null)
}));

// ── Test helpers ────────────────────────────────────────────────────────────

function renderLayout(children?: React.ReactNode) {
  return render(<AppLayout>{children}</AppLayout>);
}

function setUser(overrides: Record<string, unknown> = {}) {
  useAuthStore.setState({
    currentUser: {
      userId: 'u-1',
      displayName: 'Matheus Araújo',
      email: 'matheus@example.com',
      avatarUrl: null as null,
      workspace: { id: 'ws-1' },
      familia: { id: 'ws-1' }
    } as never,
    ...overrides
  });
}

function clearUser() {
  useAuthStore.setState({ currentUser: null });
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('AppLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearUser();
    mockListarParticipacoes.mockResolvedValue([]);
    mockListarConvitesRecebidos.mockResolvedValue([]);
  });

  it('renders the main shell container', () => {
    renderLayout();
    expect(screen.getByTestId('admin-shell')).toBeInTheDocument();
  });

  it('renders branding that contains ControleFinanceiro', () => {
    renderLayout();
    expect(screen.getAllByText(/Controle/)[0]).toBeInTheDocument();
  });

  it('renders skip-to-content accessibility link', () => {
    renderLayout();
    expect(screen.getByText('Pular para o conteúdo principal')).toBeInTheDocument();
  });

  it('renders page title from appShellStore', () => {
    renderLayout();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('renders children in main content area when provided', () => {
    renderLayout(<p>Conteúdo aqui</p>);
    expect(screen.getByText('Conteúdo aqui')).toBeInTheDocument();
  });

  it('marca o item ativo da navegação com aria-current e limita a largura do conteúdo (PROD-02/PROD-04)', () => {
    renderLayout(<p>Conteúdo</p>);
    const sidebar = document.querySelector('aside nav') as HTMLElement;
    const ativos = sidebar.querySelectorAll('a[aria-current="page"]');
    expect(ativos.length).toBe(1);
    expect(ativos[0]).toHaveAttribute('href', '/dashboard');
    expect(sidebar.querySelector('button[aria-expanded]')).not.toBeNull();
    expect(screen.getByText('Conteúdo').closest('.max-w-\\(--content-max-w\\)')).not.toBeNull();
  });

  it('renders Outlet when no children provided', () => {
    renderLayout();
    expect(screen.getByTestId('outlet')).toBeInTheDocument();
  });

  it('renders user display name when currentUser is set', async () => {
    setUser();
    renderLayout();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Menu da conta de Matheus Araújo' })).toHaveTextContent('Matheus Araújo');
    });
  });

  it('renders initial avatar letter when avatarUrl is null', async () => {
    setUser();
    renderLayout();
    await waitFor(() => {
      const letters = screen.getAllByText('M');
      expect(letters.length).toBeGreaterThan(0);
    });
  });

  it('renders avatar image when avatarUrl is provided', async () => {
    useAuthStore.setState({
      currentUser: {
        userId: 'u-2',
        displayName: 'Joao',
        email: 'joao@example.com',
        avatarUrl: 'https://example.com/avatar.jpg',
        workspace: { id: 'ws-1' },
        familia: { id: 'ws-1' }
      } as never
    });
    renderLayout();
    await waitFor(() => {
      // Imagem decorativa (alt vazio): o nome já está no rótulo do botão do menu.
      const avatarImgs = Array.from(document.querySelectorAll('img'));
      expect(avatarImgs.some((img) => img.getAttribute('src')?.includes('avatar.jpg'))).toBe(true);
    });
  });

  it('Sair fica dentro do menu do avatar, não solto no header (UX-M-17/PROD-03)', async () => {
    setUser();
    renderLayout();
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    expect(screen.getByRole('dialog', { name: 'Menu da conta' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it('menu do avatar fecha com Esc e devolve o foco ao botão', async () => {
    setUser();
    renderLayout();
    const trigger = screen.getByRole('button', { name: /Menu da conta/ });
    await userEvent.click(trigger);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Menu da conta' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('menu do avatar tem as páginas da conta e alterna o tema (PROD-04/PROD-07)', async () => {
    setUser();
    renderLayout();
    // "Conta" sai da sidebar e vai para o menu do avatar.
    expect(document.querySelector('aside')?.textContent).not.toContain('Configuração da LLM');
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    const menu = screen.getByRole('dialog', { name: 'Menu da conta' });
    expect(menu).toHaveTextContent('Configuração da LLM');
    expect(menu).toHaveTextContent('Espaços');
    await userEvent.click(screen.getByRole('button', { name: /Claro/ }));
    expect(useThemeStore.getState().preference).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('button', { name: /Claro/ })).toHaveAttribute('aria-pressed', 'true');
    useThemeStore.getState().setPreference('dark');
  });

  it('seletor de espaço só aparece com mais de um espaço (UX-W-33) e troca pelo menu', async () => {
    const reload = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, reload } });
    mockListarParticipacoes.mockResolvedValue([{ id: 'ws-1', nome: 'Família Araújo', meuPapel: 'Administrador' }]);
    setUser();
    const { unmount } = renderLayout();
    await waitFor(() => expect(mockListarParticipacoes).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    expect(screen.getByText('Espaço: Família Araújo')).toBeInTheDocument();
    expect(screen.queryByText('Trocar de espaço')).not.toBeInTheDocument();
    unmount();

    mockListarParticipacoes.mockResolvedValue([
      { id: 'ws-1', nome: 'Família Araújo', meuPapel: 'Administrador' },
      { id: 'ws-2', nome: 'Empresa', meuPapel: 'Membro' },
    ]);
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    await userEvent.click(await screen.findByRole('button', { name: /Empresa/ }));
    await waitFor(() => expect(mockSelecionarWorkspace).toHaveBeenCalledWith('ws-2'));
    expect(reload).toHaveBeenCalled();
    expect(sessionStorage.getItem('shell-flash-message')).toBe('Espaço ativo atualizado');
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    sessionStorage.clear();
  });

  it('"Mais" na barra inferior abre o drawer (PROD-08), com Cadastros recolhido', async () => {
    setUser();
    renderLayout();
    expect(screen.queryByLabelText('Abrir menu')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mais opções do menu' }));
    const drawer = await screen.findByRole('dialog', { name: 'Menu' });
    const cadastros = Array.from(drawer.querySelectorAll('button[aria-expanded]')).find((b) => b.textContent?.includes('Cadastros'));
    expect(cadastros).toHaveAttribute('aria-expanded', 'false');
    expect(drawer).toHaveTextContent('Sair');
  });

  it('favorita um item e mostra o grupo Favoritos no topo (PROD-04)', async () => {
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar Faturas aos favoritos' }));
    expect(screen.getByRole('heading', { name: 'Favoritos' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('sidebar-favoritos') ?? '[]')).toEqual(['/faturas']);
  });

  it('itens inativos usam tom neutro e todo item tem ícone próprio (UX-W-16)', () => {
    renderLayout();
    const links = Array.from(document.querySelectorAll('aside nav a'));
    for (const link of links) {
      const icon = link.querySelector('.material-symbols-outlined')?.textContent?.trim();
      expect(icon).toBeTruthy();
      expect(icon).not.toBe('circle');
    }
    const inativo = links.find((link) => link.getAttribute('href') === '/faturas');
    expect(inativo?.className).toContain('text-on-surface-variant');
  });

  it('atalho ?lancar=1 abre o lançamento rápido e limpa a URL (UX-M-12)', async () => {
    const { useLocation } = await import('react-router-dom');
    vi.mocked(useLocation).mockReturnValue({ ...mockLocation, search: '?lancar=1' });
    renderLayout();
    expect(screen.getAllByTestId('quick-launch').some((b) => b.getAttribute('data-auto-open') === 'true')).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/dashboard', search: '' }, { replace: true });
    vi.mocked(useLocation).mockReturnValue(mockLocation);
  });

  it('toggles sidebar to collapsed when toggle button is clicked', async () => {
    renderLayout();
    // Initially expanded
    const expandBtn = screen.getByLabelText('Retrair menu');
    await userEvent.click(expandBtn);
    await waitFor(() => {
      expect(screen.getByLabelText('Expandir menu')).toBeInTheDocument();
    });
    expect(localStorage.getItem('sidebar-collapsed')).toBe('true');
  });

  it('toggles sidebar back to expanded when clicked again', async () => {
    renderLayout();
    const retractBtn = screen.getByLabelText('Retrair menu');
    await userEvent.click(retractBtn);
    await waitFor(() => { expect(screen.getByLabelText('Expandir menu')).toBeInTheDocument(); });
    const expandBtn = screen.getByLabelText('Expandir menu');
    await userEvent.click(expandBtn);
    await waitFor(() => {
      expect(screen.getByLabelText('Retrair menu')).toBeInTheDocument();
    });
    expect(localStorage.getItem('sidebar-collapsed')).toBe('false');
  });

  it('reads sidebar collapsed state from localStorage on mount', () => {
    localStorage.setItem('sidebar-collapsed', 'true');
    renderLayout();
    expect(screen.getByLabelText('Expandir menu')).toBeInTheDocument();
  });

  it('renders navigation groups from navigationStructure', () => {
    renderLayout();
    // At least one nav section heading should be rendered
    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.length).toBeGreaterThan(0);
  });

  it('esconde Chaves de API do menu para o Visualizador (SEG-09)', async () => {
    useAuthStore.setState({
      currentUser: { userId: 'u-1', displayName: 'Ana', workspace: { id: 'ws-1', nome: 'Casa', papel: 'Visualizador' } } as never
    });
    const { unmount } = renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    expect(screen.queryAllByRole('link', { name: /Chaves de API/ })).toHaveLength(0);
    unmount();

    useAuthStore.setState({
      currentUser: { userId: 'u-1', displayName: 'Ana', workspace: { id: 'ws-1', nome: 'Casa', papel: 'Membro' } } as never
    });
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    expect(screen.queryAllByRole('link', { name: /Chaves de API/ }).length).toBeGreaterThan(0);
  });

  it('renders bottom mobile navigation bar with Início link', () => {
    renderLayout();
    const bottomNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(bottomNav).toHaveTextContent('Início');
  });

  it('marks the bottom nav item of the current route with aria-current', async () => {
    const { useLocation } = await import('react-router-dom');
    vi.mocked(useLocation).mockReturnValue({ ...mockLocation, pathname: '/contas-pagar/novo' });
    renderLayout();
    const bottomNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const current = bottomNav.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('Lançamentos');
    vi.mocked(useLocation).mockReturnValue(mockLocation);
  });

  it('renders the quick launch action inside the bottom nav instead of a floating button', () => {
    renderLayout();
    const bottomNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(bottomNav.querySelector('[data-testid="quick-launch"]')).not.toBeNull();
    for (const button of screen.getAllByTestId('quick-launch')) {
      expect(button.className).not.toMatch(/\bfixed\b/);
    }
  });

  it('renders without user (unauthenticated state)', () => {
    clearUser();
    renderLayout();
    expect(screen.getByTestId('admin-shell')).toBeInTheDocument();
    expect(screen.queryByText('Matheus Araújo')).not.toBeInTheDocument();
  });

  it('calls logoutSession and clears session on logout click', async () => {
    setUser();
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    const logoutBtn = screen.getByRole('button', { name: 'Sair' });
    await userEvent.click(logoutBtn);
    await waitFor(() => {
      expect(mockLogoutSession).toHaveBeenCalled();
      expect(mockCancelarPush).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(useAuthStore.getState().currentUser).toBeNull();
    });
  });

  it('logout remove o dispositivo no servidor com a identidade de antes de sair, e só depois envia o logout', async () => {
    setUser();
    useAuthStore.setState({ token: 'tok-antigo' });
    const ordem: string[] = [];
    mockCancelarPush.mockImplementationOnce(async (remover: (endpoint: string) => Promise<void>) => {
      await remover('https://push.example/abc');
      ordem.push('push');
      return true;
    });
    mockLogoutSession.mockImplementationOnce(async () => { ordem.push('logout'); return true; });
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(ordem).toEqual(['push', 'logout']));
    expect(mockRemoverDispositivo).toHaveBeenCalledWith('https://push.example/abc', { Authorization: 'Bearer tok-antigo' });
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('clears session even when logoutSession API throws', async () => {
    setUser();
    mockLogoutSession.mockRejectedValueOnce(new Error('Network error'));
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    const logoutBtn = screen.getByRole('button', { name: 'Sair' });
    await userEvent.click(logoutBtn);
    await waitFor(() => {
      expect(useAuthStore.getState().currentUser).toBeNull();
    });
  });

  it('logout recusado pelo servidor (403) ainda tira o usuário e bloqueia a renovação silenciosa', async () => {
    setUser();
    mockLogoutSession.mockResolvedValueOnce(false);
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(useAuthStore.getState().currentUser).toBeNull());
    expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
    expect(isLogoutPendente()).toBe(true);
  });

  it('logout confirmado não deixa bloqueio de renovação', async () => {
    setUser();
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(useAuthStore.getState().currentUser).toBeNull());
    await waitFor(() => expect(isLogoutPendente()).toBe(false));
  });

  it('sai na hora, sem esperar a resposta do servidor (R2-FE-23)', async () => {
    setUser();
    let confirmar: (ok: boolean) => void = () => {};
    mockLogoutSession.mockReturnValueOnce(new Promise<boolean>((resolve) => { confirmar = resolve; }));
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    // A requisição ainda está pendente e o usuário já saiu, com a renovação bloqueada.
    expect(useAuthStore.getState().currentUser).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
    expect(isLogoutPendente()).toBe(true);
    confirmar(true);
    await waitFor(() => expect(isLogoutPendente()).toBe(false));
  });

  it('sem convites recebidos, o shell não mostra o aviso (SEG-22)', async () => {
    setUser();
    renderLayout();
    await waitFor(() => expect(mockListarConvitesRecebidos).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /Convites recebidos/ })).not.toBeInTheDocument();
  });

  it('mostra o aviso de convites recebidos e recarrega os espaços depois do aceite (SEG-22)', async () => {
    setUser();
    mockListarConvitesRecebidos.mockResolvedValue([
      { id: 'c1', familiaId: 'ws-9', nomeFamilia: 'Casa', papel: 'Membro', expiraEmUtc: '2026-12-20T00:00:00Z' }
    ]);
    mockAceitarConviteRecebido.mockResolvedValue({ id: 'ws-9', nome: 'Casa', meuPapel: 'Membro', membros: [], convitesPendentes: [] });
    renderLayout();

    await userEvent.click(await screen.findByRole('button', { name: 'Convites recebidos (1)' }));
    await waitFor(() => expect(mockListarParticipacoes).toHaveBeenCalledTimes(1));
    await userEvent.click(await screen.findByRole('button', { name: 'Aceitar convite para Casa' }));

    await waitFor(() => expect(mockAceitarConviteRecebido).toHaveBeenCalledWith('c1'));
    await waitFor(() => expect(mockListarParticipacoes).toHaveBeenCalledTimes(2));
  });

  it('loads workspace participacoes when user and workspace are set', async () => {
    mockListarParticipacoes.mockResolvedValue([
      { id: 'ws-1', nome: 'Família Araújo', meuPapel: 'Dono' }
    ]);
    setUser();
    renderLayout();
    await waitFor(() => {
      expect(mockListarParticipacoes).toHaveBeenCalled();
    });
  });

  it('handles participacoes load failure gracefully', async () => {
    mockListarParticipacoes.mockRejectedValueOnce(new Error('API error'));
    setUser();
    renderLayout();
    await waitFor(() => {
      expect(mockListarParticipacoes).toHaveBeenCalled();
    });
    // Should still render the layout even on error
    expect(screen.getByTestId('admin-shell')).toBeInTheDocument();
  });

  it('does not load participacoes when currentUser is null', async () => {
    clearUser();
    renderLayout();
    await waitFor(() => {
      // With no user, participacoes should not be fetched
      expect(mockListarParticipacoes).not.toHaveBeenCalled();
    });
  });

  it('toggles a navigation group collapsed state', async () => {
    renderLayout();
    // The h3 headings are rendered inside group-toggle buttons
    const geralHeadings = screen.getAllByRole('heading', { level: 3 });
    expect(geralHeadings.length).toBeGreaterThan(0);
    // Click the button that wraps the first h3 heading
    const firstGroupBtn = geralHeadings[0].closest('button');
    if (firstGroupBtn) {
      await userEvent.click(firstGroupBtn);
      await waitFor(() => {
        const stored = localStorage.getItem('sidebar-collapsed-groups');
        expect(stored).not.toBeNull();
      });
    }
  });
});

describe('AppLayout — rodada 2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearUser();
    mockListarParticipacoes.mockResolvedValue([]);
    mockListarConvitesRecebidos.mockResolvedValue([]);
  });

  it('põe o nome da tela no título do documento (R2-FE-16)', () => {
    const { unmount } = renderLayout();
    expect(document.title).toBe('Dashboard · Controle Financeiro');
    unmount();
    expect(document.title).toBe('Controle Financeiro');
  });

  it('move o foco para o título ao trocar de tela, não na primeira carga (R2-FE-16)', async () => {
    const { useLocation } = await import('react-router-dom');
    const { rerender } = renderLayout();
    const heading = screen.getByRole('heading', { name: 'Dashboard' });
    expect(heading).not.toHaveFocus();
    vi.mocked(useLocation).mockReturnValue({ ...mockLocation, pathname: '/agenda' });
    rerender(<AppLayout />);
    expect(heading).toHaveFocus();
    vi.mocked(useLocation).mockReturnValue(mockLocation);
  });

  it('atalho do app ?lancar=receber abre o lançamento rápido já no tipo (S13)', async () => {
    const { useLocation } = await import('react-router-dom');
    vi.mocked(useLocation).mockReturnValue({ ...mockLocation, search: '?lancar=receber' });
    renderLayout();
    const aberto = screen.getAllByTestId('quick-launch').find((b) => b.getAttribute('data-auto-open') === 'true');
    expect(aberto).toHaveAttribute('data-auto-open-tipo', 'receber');
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/dashboard', search: '' }, { replace: true });
    vi.mocked(useLocation).mockReturnValue(mockLocation);
  });

  it('só um dos botões de lançamento atende aos pedidos externos (S5)', () => {
    renderLayout();
    expect(screen.getAllByTestId('quick-launch').filter((b) => b.getAttribute('data-listen') === 'true')).toHaveLength(1);
  });

  it('atalhos: N pede o lançamento rápido, ? abre a ajuda e G+P navega (S5)', async () => {
    const { useQuickLaunchStore } = await import('../store/quick-launch-store');
    useQuickLaunchStore.getState().consume();
    setUser();
    renderLayout();
    await userEvent.keyboard('n');
    expect(useQuickLaunchStore.getState().request).not.toBeNull();
    useQuickLaunchStore.getState().consume();

    await userEvent.keyboard('gp');
    expect(mockNavigate).toHaveBeenCalledWith('/contas-pagar');

    await userEvent.keyboard('?');
    const ajuda = await screen.findByRole('dialog', { name: 'Atalhos de teclado' });
    expect(ajuda).toHaveTextContent('Abrir o lançamento rápido');
    // Com diálogo aberto os atalhos ficam suspensos.
    await userEvent.keyboard('n');
    expect(useQuickLaunchStore.getState().request).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Atalhos de teclado' })).not.toBeInTheDocument());
  });

  it('a ajuda de atalhos fica no menu da conta (S5)', async () => {
    setUser();
    renderLayout();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    await userEvent.click(screen.getByRole('button', { name: /Atalhos de teclado/ }));
    expect(await screen.findByRole('dialog', { name: 'Atalhos de teclado' })).toBeInTheDocument();
  });

  it('Ctrl+K abre a paleta, filtra sem acento e navega com Enter (S5)', async () => {
    setUser();
    renderLayout();
    await userEvent.keyboard('{Control>}k{/Control}');
    const campo = await screen.findByRole('combobox', { name: 'Buscar tela ou ação' });
    expect(campo).toHaveFocus();
    await userEvent.type(campo, 'orcamento');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await userEvent.keyboard('{Enter}');
    expect(mockNavigate).toHaveBeenCalledWith('/orcamento');
    expect(screen.queryByRole('combobox', { name: 'Buscar tela ou ação' })).not.toBeInTheDocument();
  });

  it('paleta: setas percorrem, Esc fecha e busca sem resultado avisa', async () => {
    renderLayout();
    await userEvent.keyboard('{Control>}k{/Control}');
    const campo = await screen.findByRole('combobox', { name: 'Buscar tela ou ação' });
    await userEvent.keyboard('{ArrowDown}{ArrowUp}{ArrowUp}');
    expect(screen.getAllByRole('option').at(-1)).toHaveAttribute('aria-selected', 'true');
    await userEvent.type(campo, 'zzzz');
    expect(screen.getByText('Nenhuma tela encontrada.')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: 'Buscar tela ou ação' })).not.toBeInTheDocument();
  });

  it('atalhos não disparam enquanto o usuário digita num campo', async () => {
    const { useQuickLaunchStore } = await import('../store/quick-launch-store');
    useQuickLaunchStore.getState().consume();
    renderLayout(<input aria-label="campo livre" />);
    await userEvent.type(screen.getByLabelText('campo livre'), 'n?g');
    expect(useQuickLaunchStore.getState().request).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Atalhos de teclado' })).not.toBeInTheDocument();
  });

  it('"/" leva o foco para a busca da lista', async () => {
    renderLayout(<input type="search" aria-label="Buscar na lista" />);
    await userEvent.keyboard('/');
    expect(screen.getByLabelText('Buscar na lista')).toHaveFocus();
  });
});

