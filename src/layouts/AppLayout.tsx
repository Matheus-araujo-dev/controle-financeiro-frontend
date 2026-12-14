import { cancelarPushDoAparelho } from '../shared/push-cleanup';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Outlet, useLocation, useMatches, useNavigate } from 'react-router-dom';
import { PageHeaderActionsSlotContext } from '../components/layout/PageHeaderActionsSlot';
import { navigationForPapel, navigationItems, type NavGroup, type NavItem } from '../constants/navigation';
import { usePapelAtual } from '../security/papel';
import { bottomNavItems, isBottomNavItemActive } from './bottom-nav';
import { useAppShellStore } from '../store/app-shell-store';
import { clearLogoutPendente, markLogoutPendente, useAuthStore, useCurrentUser } from '../store/auth-store';
import { logoutSession } from '../services/http/auth-api';
import { alertasApi } from '../services/http/alertas-api';
import { authHeadersForFetch } from '../services/http/api-client';
import { QuickLaunchButton } from '../components/quick-launch/QuickLaunchButton';
import { Tooltip } from '../components/ui/Tooltip';
import { listarMinhasParticipacoes, selecionarWorkspace, type ParticipacaoWorkspaceResponse } from '../features/familia/familia-api';
import { notify } from '../store/notification-store';
import { getApiErrorMessage } from '../services/http/api-error';
import { OfflineIndicator } from '../components/layout/OfflineIndicator';
import { ConvitesRecebidos } from '../features/familia/ConvitesRecebidos';
import { RouteErrorBoundary } from '../components/ErrorBoundary';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { Avatar, UserMenu } from './UserMenu';
import { setFlashMessage, showPendingFlashMessage } from './workspace-switch';
import { useSidebarFavorites } from './sidebar-favorites';
import { ShellShortcuts } from './ShellShortcuts';
import { RouteLoading } from './RouteLoading';
import { preloadRoute } from '../routes/route-preload';
import { hasOpenModal } from '../shared/modal-stack';

const APP_NAME = 'Controle Financeiro';

/** `?lancar=` dos atalhos do ícone do app: `1` abre no tipo padrão; `pagar`/`receber` já no tipo (S13). */
function readLaunchShortcut(search: string): { open: boolean; tipo?: 'pagar' | 'receber' } {
  const value = new URLSearchParams(search).get('lancar');
  if (value === 'pagar' || value === 'receber') return { open: true, tipo: value };
  return { open: value === '1' };
}

type RouteHandle = {
  title?: string;
};

function readSidebarCollapsed(): boolean {
  try { return localStorage.getItem('sidebar-collapsed') === 'true'; } catch { return false; }
}

function readCollapsedGroups(): Set<string> {
  try {
    const stored = localStorage.getItem('sidebar-collapsed-groups');
    if (stored) return new Set<string>(JSON.parse(stored) as string[]);
  } catch { /* ignore */ }
  return new Set<string>();
}

function Brand({ className = '' }: { className?: string }) {
  return (
    <span className={`font-headline font-black tracking-tighter whitespace-nowrap text-primary ${className}`}>
      Controle<span className="text-on-surface">Financeiro</span>
    </span>
  );
}

/** Item de navegação: ativo em primary + negrito; inativo em tom neutro (UX-W-16). */
function NavLink({
  item,
  active,
  collapsed = false,
  onNavigate,
  trailing,
}: {
  item: NavItem;
  active: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="group/nav relative">
      <Link
        to={item.key}
        onClick={onNavigate}
        onPointerEnter={() => preloadRoute(item.key)}
        onFocus={() => preloadRoute(item.key)}
        onTouchStart={() => preloadRoute(item.key)}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={`flex min-h-11 items-center transition-colors ${
          collapsed ? 'mx-1.5 justify-center rounded-control' : 'gap-3 pl-4 pr-10 text-sm'
        } ${
          active
            ? `bg-primary/10 font-semibold text-primary ${collapsed ? '' : 'border-r-4 border-primary'}`
            : 'font-medium text-on-surface-variant hover:bg-on-surface/5 hover:text-on-surface'
        }`}
      >
        <span
          aria-hidden="true"
          className="material-symbols-outlined shrink-0 text-xl"
          style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
        >
          {item.icon}
        </span>
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
      {trailing}
    </div>
  );
}

interface AppLayoutProps {
  children?: React.ReactNode;
}

/**
 * Shell do app (antes `NeonLedgerLayout`): header fixo com menu do avatar, sidebar no
 * desktop, drawer + barra inferior no celular. Alturas e larguras vêm das variáveis
 * `--header-h`/`--shell-header-h`/`--sidebar-w` de `styles/theme.css` (PROD-02).
 */
// O POST de logout segue em segundo plano com prazo curto.
const LOGOUT_TIMEOUT_MS = 8000;

export function AppLayout({ children }: AppLayoutProps) {
  const matches = useMatches();
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useCurrentUser();
  const papelAtual = usePapelAtual();
  const compact = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const navigation = useMemo(() => navigationForPapel(papelAtual), [papelAtual]);
  const sidebarGroups = useMemo(() => navigation.filter((group) => !group.inUserMenu), [navigation]);
  const accountItems = useMemo(() => navigation.filter((group) => group.inUserMenu).flatMap((group) => group.items), [navigation]);
  const allNavItems = useMemo(() => navigation.flatMap((group) => group.items), [navigation]);
  const { pageTitle, setPageTitle } = useAppShellStore();
  const { favorites, toggle: toggleFavorite } = useSidebarFavorites();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(readCollapsedGroups);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerCollapsedGroups, setDrawerCollapsedGroups] = useState<Set<string>>(
    () => new Set(navigation.filter((group) => group.collapsedByDefault).map((group) => group.key))
  );
  const [participacoes, setParticipacoes] = useState<ParticipacaoWorkspaceResponse[]>([]);
  const [headerActionsSlot, setHeaderActionsSlot] = useState<HTMLElement | null>(null);
  const [switchingWorkspace, setSwitchingWorkspace] = useState(false);
  const [convitesFaixaMobile, setConvitesFaixaMobile] = useState<HTMLElement | null>(null);
  // Incrementado depois de aceitar um convite: a lista de espaços do menu é recarregada.
  const [participacoesVersao, setParticipacoesVersao] = useState(0);
  const activeWorkspaceId = currentUser?.workspace?.id ?? currentUser?.familia?.id;
  // Atalho do manifesto "Lançamento rápido" (/dashboard?lancar=1, UX-M-12).
  const [launchShortcut] = useState(() => readLaunchShortcut(location.search));
  const launchFromShortcut = launchShortcut.open;
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousPathname = useRef(location.pathname);

  const breadcrumbTitles = useMemo(
    () =>
      matches
        .map((match) => (match.handle as RouteHandle | undefined)?.title)
        .filter((title): title is string => Boolean(title)),
    [matches]
  );

  const selectedKey = useMemo(() => {
    const currentPath = location.pathname;
    const candidates = navigationItems
      .flatMap((item) => [item.key, ...(item.aliases ?? [])].map((prefix) => ({ key: item.key, prefix })))
      .sort((left, right) => right.prefix.length - left.prefix.length);
    return (
      candidates.find(({ prefix }) => currentPath === prefix || currentPath.startsWith(`${prefix}/`))?.key ?? '/dashboard'
    );
  }, [location.pathname]);

  const favoriteItems = useMemo(
    () => favorites.map((key) => sidebarGroups.flatMap((group) => group.items).find((item) => item.key === key)).filter((item): item is NavItem => Boolean(item)),
    [favorites, sidebarGroups]
  );

  useEffect(() => {
    const title = breadcrumbTitles.at(-1) ?? 'Dashboard';
    setPageTitle(title);
    // Aba, histórico e alternador de apps mostram a tela atual (R2-FE-16, WCAG 2.4.2).
    document.title = `${title} · ${APP_NAME}`;
  }, [breadcrumbTitles, setPageTitle]);

  useEffect(() => () => { document.title = APP_NAME; }, []);

  // Ao trocar de tela, o foco vai para o título: leitores de tela anunciam a página nova e o
  // Tab recomeça do conteúdo, não do link clicado no menu.
  useEffect(() => {
    if (previousPathname.current === location.pathname) return;
    previousPathname.current = location.pathname;
    if (hasOpenModal()) return;
    pageHeadingRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  useEffect(() => {
    showPendingFlashMessage();
  }, []);

  useEffect(() => {
    if (!launchFromShortcut) return;
    const params = new URLSearchParams(location.search);
    if (!params.has('lancar')) return;
    params.delete('lancar');
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '' }, { replace: true });
  }, [launchFromShortcut, location.pathname, location.search, navigate]);

  const currentUserId = currentUser?.userId;
  useEffect(() => {
    if (!currentUserId || !activeWorkspaceId) {
      setParticipacoes([]);
      return;
    }

    let cancelled = false;
    void listarMinhasParticipacoes()
      .then((items) => {
        if (!cancelled) setParticipacoes(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        if (!cancelled) setParticipacoes([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId, currentUserId, participacoesVersao]);

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem('sidebar-collapsed', String(next)); } catch { /* ignore */ }
      return next;
    });
  }

  function toggleGroup(groupKey: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey);
      try { localStorage.setItem('sidebar-collapsed-groups', JSON.stringify([...next])); } catch { /* ignore */ }
      return next;
    });
  }

  function toggleDrawerGroup(groupKey: string) {
    setDrawerCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey);
      return next;
    });
  }

  const handleLogout = () => {
    const { clearSession } = useAuthStore.getState();
    // Sai na hora (R2-FE-23): a tela não fica com os dados à mostra esperando a rede. A marca
    // otimista bloqueia a renovação silenciosa até o servidor confirmar; se ele não confirmar
    // (ex.: 403 ou sem rede), o bloqueio vale até o próximo login.
    markLogoutPendente();
    // Aparelho compartilhado: quem sai não deve continuar recebendo alertas aqui (R2-FE-43). A
    // inscrição é removida no servidor pelo endpoint, com a identidade lida antes de a sessão local
    // ser apagada, e só então o navegador cancela e o logout é enviado (depois dele o token não vale).
    const identidade = authHeadersForFetch();
    void cancelarPushDoAparelho((endpoint) => alertasApi.push.removerDispositivo(endpoint, identidade))
      .catch(() => false)
      .then(() => logoutSession(LOGOUT_TIMEOUT_MS))
      .catch(() => false)
      .then((confirmado) => {
        // Se o usuário já entrou de novo, o login limpou a marca e não há nada a fazer.
        if (confirmado && !useAuthStore.getState().currentUser) clearLogoutPendente();
      });
    clearSession();
    navigate('/login', { replace: true });
  };

  const handleSelecionarEspaco = async (familiaId: string) => {
    if (!familiaId || familiaId === activeWorkspaceId) return;

    try {
      setSwitchingWorkspace(true);
      const response = await selecionarWorkspace(familiaId);
      useAuthStore.getState().applyTokenResponse(response.sessao);
      // O reload limpa todo o estado do espaço anterior; a confirmação aparece depois dele.
      setFlashMessage('Espaço ativo atualizado');
      window.location.reload();
    } catch (err) {
      notify('error', 'Não foi possível trocar de espaço', getApiErrorMessage(err));
      setSwitchingWorkspace(false);
    }
  };

  const renderGroupHeader = (group: NavGroup, collapsed: boolean, onToggle: () => void) => (
    <button
      type="button"
      aria-expanded={!collapsed}
      onClick={onToggle}
      className="flex min-h-9 w-full items-center justify-between px-4 text-on-surface-variant transition-colors hover:text-on-surface"
    >
      <h3 className="text-eyebrow font-bold uppercase tracking-wider">{group.label}</h3>
      <span
        aria-hidden="true"
        className="material-symbols-outlined text-base transition-transform duration-200"
        style={{ transform: collapsed ? 'rotate(0deg)' : 'rotate(90deg)' }}
      >
        chevron_right
      </span>
    </button>
  );

  return (
    <div className="min-h-dvh bg-surface font-body text-on-surface" data-testid="admin-shell">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-primary focus:text-on-primary focus:rounded-lg focus:outline-none"
      >
        Pular para o conteúdo principal
      </a>

      {/* Header: altura fixa (--header-h) + status bar; nada de altura "presumida" (UX-W-13). */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-on-surface/5 bg-surface/90 pt-safe backdrop-blur-md">
        <div className="flex h-(--header-h) items-center justify-between gap-3 px-safe-4 md:px-safe-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/dashboard" aria-label="Controle Financeiro — início" className="hidden shrink-0 sm:block">
              <Brand className="text-xl lg:text-2xl" />
            </Link>
            {/* No celular, o título da página ocupa o lugar do logotipo (UX-M-08). */}
            <span className="truncate font-headline text-lg font-bold text-on-surface sm:hidden" aria-hidden="true">
              {pageTitle}
            </span>
            <nav aria-label="Trilha" className="hidden min-w-0 items-center gap-1 text-sm font-medium text-on-surface-variant md:flex">
              {breadcrumbTitles.map((title, index) => (
                <React.Fragment key={`${title}-${index}`}>
                  {index > 0 && <span aria-hidden="true" className="material-symbols-outlined text-base">chevron_right</span>}
                  <span className={`truncate ${index === breadcrumbTitles.length - 1 ? 'text-on-surface' : ''}`}>{title}</span>
                </React.Fragment>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div className="hidden lg:flex">
              <QuickLaunchButton
                autoOpen={launchFromShortcut && !compact}
                autoOpenTipo={launchShortcut.tipo}
                listenRequests={!compact}
                icon={<span aria-hidden="true" className="material-symbols-outlined block text-lg leading-none">add</span>}
              >
                Lançar
              </QuickLaunchButton>
            </div>
            {currentUser && activeWorkspaceId ? (
              <ConvitesRecebidos
                key={currentUser.userId}
                onAceito={() => setParticipacoesVersao((versao) => versao + 1)}
                onIrParaEspaco={(familiaId) => void handleSelecionarEspaco(familiaId)}
                faixaMobile={convitesFaixaMobile}
              />
            ) : null}
            <Tooltip content="Notificações" side="bottom">
              <Link
                to="/alertas"
                aria-label="Notificações"
                className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-on-surface/5 hover:text-on-surface"
              >
                <span aria-hidden="true" className="material-symbols-outlined">notifications</span>
              </Link>
            </Tooltip>
            {currentUser && (
              <UserMenu
                displayName={currentUser.displayName}
                avatarUrl={currentUser.avatarUrl}
                participacoes={participacoes}
                activeWorkspaceId={activeWorkspaceId}
                switchingWorkspace={switchingWorkspace}
                onSelectWorkspace={(id) => void handleSelecionarEspaco(id)}
                accountItems={accountItems}
                selectedKey={selectedKey}
                onLogout={() => void handleLogout()}
                onShowShortcuts={compact ? undefined : () => setShortcutsHelpOpen(true)}
              />
            )}
          </div>
        </div>
      </header>

      <aside
        aria-label="Menu lateral"
        className={`fixed bottom-0 left-0 top-(--shell-header-h) z-40 hidden flex-col border-r border-on-surface/5 bg-surface-container transition-[width] duration-200 lg:flex ${
          sidebarCollapsed ? 'w-(--sidebar-w-collapsed)' : 'w-(--sidebar-w)'
        }`}
      >
        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto py-4">
          {!sidebarCollapsed && favoriteItems.length > 0 && (
            <div className="mb-4">
              <h3 className="px-4 pb-1 text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">Favoritos</h3>
              {favoriteItems.map((item) => (
                <NavLink key={`fav-${item.key}`} item={item} active={item.key === selectedKey} />
              ))}
            </div>
          )}
          {sidebarGroups.map((group) => {
            const isGroupCollapsed = collapsedGroups.has(group.key);
            return (
              <div key={group.key} className="mb-4">
                {sidebarCollapsed ? (
                  <div className="mx-2 mb-2 h-px bg-on-surface/10" />
                ) : (
                  renderGroupHeader(group, isGroupCollapsed, () => toggleGroup(group.key))
                )}
                {(sidebarCollapsed || !isGroupCollapsed) && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const favorite = favorites.includes(item.key);
                      return (
                        <Tooltip key={item.key} content={item.label} side="right" disabled={!sidebarCollapsed}>
                          <NavLink
                            item={item}
                            active={item.key === selectedKey}
                            collapsed={sidebarCollapsed}
                            trailing={
                              sidebarCollapsed ? null : (
                                <button
                                  type="button"
                                  onClick={() => toggleFavorite(item.key)}
                                  aria-pressed={favorite}
                                  aria-label={favorite ? `Remover ${item.label} dos favoritos` : `Adicionar ${item.label} aos favoritos`}
                                  className={`absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-on-surface-variant transition-opacity hover:text-primary focus-visible:opacity-100 group-hover/nav:opacity-100 [@media(hover:none)]:opacity-100 ${
                                    favorite ? 'opacity-100 text-primary' : 'opacity-0'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="material-symbols-outlined text-lg"
                                    style={favorite ? { fontVariationSettings: "'FILL' 1" } : undefined}
                                  >
                                    star
                                  </span>
                                </button>
                              )
                            }
                          />
                        </Tooltip>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        {/* Recolher/expandir como item de 44px no rodapé (antes era uma alça de 16px, UX-M-04). */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? 'Expandir menu' : 'Retrair menu'}
          aria-expanded={!sidebarCollapsed}
          className={`flex min-h-11 shrink-0 items-center gap-3 border-t border-on-surface/5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-on-surface/5 hover:text-on-surface ${
            sidebarCollapsed ? 'justify-center' : 'px-4'
          }`}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-xl">
            {sidebarCollapsed ? 'left_panel_open' : 'left_panel_close'}
          </span>
          {!sidebarCollapsed && 'Recolher menu'}
        </button>
      </aside>

      <main
        id="main-content"
        className={`min-h-dvh px-safe-4 pb-safe-26 pt-[calc(var(--shell-header-h)+1rem)] sm:pt-[calc(var(--shell-header-h)+1.5rem)] transition-[margin] duration-200 md:px-safe-8 lg:pb-12 ${
          sidebarCollapsed ? 'lg:ml-(--sidebar-w-collapsed)' : 'lg:ml-(--sidebar-w)'
        }`}
      >
        {/* Largura máxima centralizada em monitores largos (PROD-02). */}
        <div className="mx-auto w-full max-w-(--content-max-w)">
          <OfflineIndicator />
          <div ref={(el) => { if (el !== null) setConvitesFaixaMobile(el); }} />
          {/* Sem eyebrow fixo (UX-M-08). No celular o título já está no header: aqui fica só para leitores de tela. */}
          <header className="mb-2 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <h1 ref={pageHeadingRef} tabIndex={-1} className="max-sm:sr-only text-2xl font-black font-headline text-on-surface outline-none md:text-3xl !mb-0">{pageTitle}</h1>
            <div
              ref={(el) => { if (el !== null) setHeaderActionsSlot(el); }}
              className="flex min-w-0 flex-wrap items-center gap-2 empty:hidden"
            />
          </header>
          <PageHeaderActionsSlotContext.Provider value={headerActionsSlot}>
            {/* Erro numa página não derruba o shell; reinicia ao trocar de rota (UX-W-30). */}
            <RouteErrorBoundary resetKey={location.pathname}>
              {/* Fronteira nova a cada tela: o esqueleto aparece enquanto o chunk da rota chega,
                  em vez de a tela anterior ficar parada sem retorno (R2-FE-15). */}
              <Suspense key={location.pathname} fallback={<RouteLoading />}>
                {children ?? <Outlet />}
              </Suspense>
            </RouteErrorBoundary>
          </PageHeaderActionsSlotContext.Provider>
        </div>
      </main>

      <ShellShortcuts
        items={allNavItems}
        helpOpen={shortcutsHelpOpen}
        onHelpOpenChange={setShortcutsHelpOpen}
      />

      {/* ── Drawer mobile ("Mais") ─────────────────────────────────────────── */}
      {drawerOpen && createPortal(
        <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="absolute bottom-0 left-0 top-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-surface-container pb-safe pt-safe shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-on-surface/5 px-4 py-3">
              <Link to="/dashboard" onClick={() => setDrawerOpen(false)}>
                <Brand className="text-xl" />
              </Link>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar menu"
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-on-surface/5"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            {currentUser && (
              <div className="flex shrink-0 items-center gap-3 border-b border-on-surface/5 px-4 py-3">
                <Avatar displayName={currentUser.displayName} avatarUrl={currentUser.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-on-surface">{currentUser.displayName}</p>
                  {participacoes.find((item) => item.id === activeWorkspaceId) && (
                    <p className="truncate text-xs text-on-surface-variant">
                      Espaço: {participacoes.find((item) => item.id === activeWorkspaceId)?.nome}
                    </p>
                  )}
                </div>
              </div>
            )}

            <nav aria-label="Menu principal" className="flex-1 overflow-y-auto py-3">
              {navigation.map((group) => {
                const isGroupCollapsed = drawerCollapsedGroups.has(group.key);
                return (
                  <div key={group.key} className="mb-2">
                    {renderGroupHeader(group, isGroupCollapsed, () => toggleDrawerGroup(group.key))}
                    {!isGroupCollapsed && (
                      <div className="mt-0.5">
                        {group.items.map((item) => (
                          <NavLink key={item.key} item={item} active={item.key === selectedKey} onNavigate={() => setDrawerOpen(false)} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="shrink-0 border-t border-on-surface/5 px-2 py-2">
              <button
                type="button"
                onClick={() => { setDrawerOpen(false); void handleLogout(); }}
                className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-sm font-semibold text-error transition-colors hover:bg-error/10"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-xl">logout</span>
                Sair
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Barra inferior: Início · Lançamentos · [Lançar] · Faturas · Mais (PROD-08) ── */}
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 left-0 z-50 grid w-full grid-cols-5 items-center border-t border-on-surface/10 bg-surface-container/95 px-safe-2 pb-safe-1 pt-1 backdrop-blur-xl lg:hidden"
      >
        {bottomNavItems.map((item, index) => {
          const active = isBottomNavItemActive(location.pathname, item);
          return (
            <React.Fragment key={item.to}>
              {index === 2 && (
                <div className="flex items-center justify-center">
                  {/* Ação central (antes era um FAB flutuante que cobria conteúdo). */}
                  <QuickLaunchButton
                    autoOpen={launchFromShortcut && compact}
                    autoOpenTipo={launchShortcut.tipo}
                    listenRequests={compact}
                    className="!h-12 !w-12 !min-w-0 !rounded-full !p-0 shadow-[0_6px_20px_rgba(0,0,0,0.25)]"
                  />
                </div>
              )}
              <Link
                to={item.to}
                onTouchStart={() => preloadRoute(item.to)}
                onPointerEnter={() => preloadRoute(item.to)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 px-0 text-eyebrow font-semibold tracking-tight transition-colors ${
                  active ? 'text-primary' : 'text-on-surface-variant'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined" style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}>
                  {item.icon}
                </span>
                {/* Em telas de 360–390 px "Lançamentos" não cabe no tamanho padrão: reduz em vez de cortar. */}
                <span className="max-w-full truncate max-[400px]:text-[10px] max-[400px]:tracking-[-0.02em]">{item.label}</span>
              </Link>
            </React.Fragment>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-expanded={drawerOpen}
          aria-label="Mais opções do menu"
          className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 px-0 text-eyebrow font-semibold tracking-tight text-on-surface-variant"
        >
          <span aria-hidden="true" className="material-symbols-outlined">more_horiz</span>
          Mais
        </button>
      </nav>
    </div>
  );
}
