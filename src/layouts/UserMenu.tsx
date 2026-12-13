import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { NavItem } from '../constants/navigation';
import type { ParticipacaoWorkspaceResponse } from '../features/familia/familia-api';
import { useThemeStore, type ThemePreference } from '../store/theme-store';
import { useInstallPrompt } from '../shared/install-prompt';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: string }[] = [
  { value: 'light', label: 'Claro', icon: 'light_mode' },
  { value: 'dark', label: 'Escuro', icon: 'dark_mode' },
  { value: 'system', label: 'Sistema', icon: 'contrast' },
];

type UserMenuProps = {
  displayName: string;
  avatarUrl?: string | null;
  participacoes: ParticipacaoWorkspaceResponse[];
  activeWorkspaceId?: string;
  switchingWorkspace: boolean;
  onSelectWorkspace: (id: string) => void;
  accountItems: NavItem[];
  selectedKey: string;
  onLogout: () => void;
  /** Abre a lista de atalhos de teclado (só no desktop). */
  onShowShortcuts?: () => void;
};

export function Avatar({ displayName, avatarUrl, size = 'md' }: { displayName: string; avatarUrl?: string | null; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-8 w-8 text-sm' : 'h-10 w-10';
  // Imagem quebrada (URL expirada, bloqueio de rede) cai na inicial do nome.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(avatarUrl) && failedUrl !== avatarUrl;
  return (
    <span
      className={`${box} flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-primary/30 bg-surface-container font-bold text-primary`}
    >
      {showImage ? (
        <img
          alt=""
          src={avatarUrl ?? undefined}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(avatarUrl ?? null)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{(displayName || '?').charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
}

/**
 * Menu do avatar (PROD-03/UX-M-17/UX-W-13/UX-W-33): nome, espaço ativo e troca de espaço
 * (só com mais de um), páginas da conta, tema (PROD-07) e Sair — que deixa de ser um botão
 * vermelho solto no header, a um toque do avatar.
 */
export function UserMenu({
  displayName,
  avatarUrl,
  participacoes,
  activeWorkspaceId,
  switchingWorkspace,
  onSelectWorkspace,
  accountItems,
  selectedKey,
  onLogout,
  onShowShortcuts,
}: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const themePreference = useThemeStore((state) => state.preference);
  const setThemePreference = useThemeStore((state) => state.setPreference);
  const install = useInstallPrompt();
  const activeWorkspace = participacoes.find((item) => item.id === activeWorkspaceId);

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Menu da conta de ${displayName}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-full transition-colors hover:bg-on-surface/5 lg:pr-2"
      >
        <Avatar displayName={displayName} avatarUrl={avatarUrl} />
        <span className="hidden max-w-[160px] truncate text-sm font-semibold text-on-surface xl:inline">{displayName}</span>
        <span aria-hidden="true" className="material-symbols-outlined hidden text-lg text-on-surface-variant xl:inline">
          expand_more
        </span>
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Menu da conta"
          className="absolute right-0 top-[calc(100%+8px)] z-[60] w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-on-surface/10 bg-surface-container-high shadow-[0_20px_48px_rgba(0,0,0,0.3)]"
        >
          <div className="flex items-center gap-3 border-b border-on-surface/5 px-4 py-3">
            <Avatar displayName={displayName} avatarUrl={avatarUrl} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-on-surface">{displayName}</p>
              {activeWorkspace && (
                <p className="truncate text-xs text-on-surface-variant">Espaço: {activeWorkspace.nome}</p>
              )}
            </div>
          </div>

          {participacoes.length > 1 && (
            <fieldset className="border-b border-on-surface/5 px-2 py-2" disabled={switchingWorkspace}>
              <legend className="px-2 pb-1 text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">Trocar de espaço</legend>
              {participacoes.map((item) => {
                const active = item.id === activeWorkspaceId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (!active) onSelectWorkspace(item.id);
                    }}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left text-sm transition-colors hover:bg-on-surface/5 ${
                      active ? 'font-semibold text-primary' : 'text-on-surface'
                    }`}
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-xl">
                      {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.nome}</span>
                    <span className="shrink-0 text-xs text-on-surface-variant">{item.meuPapel}</span>
                  </button>
                );
              })}
            </fieldset>
          )}

          <nav aria-label="Conta" className="border-b border-on-surface/5 px-2 py-2">
            {accountItems.map((item) => (
              <Link
                key={item.key}
                to={item.key}
                onClick={close}
                aria-current={item.key === selectedKey ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-control px-2 text-sm transition-colors hover:bg-on-surface/5 ${
                  item.key === selectedKey ? 'font-semibold text-primary' : 'text-on-surface'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-xl text-on-surface-variant">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="border-b border-on-surface/5 px-4 py-3">
            <p id={`${panelId}-tema`} className="mb-2 text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">
              Tema
            </p>
            <div role="group" aria-labelledby={`${panelId}-tema`} className="grid grid-cols-3 gap-1 rounded-control bg-surface-container-low p-1">
              {THEME_OPTIONS.map((option) => {
                const active = themePreference === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setThemePreference(option.value)}
                    className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold transition-colors ${
                      active ? 'bg-primary/15 text-primary' : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-lg">
                      {option.icon}
                    </span>
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {onShowShortcuts || install.available ? (
            <div className="border-b border-on-surface/5 px-2 py-2">
              {install.available ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    void install.prompt();
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-sm text-on-surface transition-colors hover:bg-on-surface/5"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-xl text-on-surface-variant">install_mobile</span>
                  Instalar app
                </button>
              ) : null}
              {onShowShortcuts ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onShowShortcuts();
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-sm text-on-surface transition-colors hover:bg-on-surface/5"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-xl text-on-surface-variant">keyboard</span>
                  <span className="flex-1 text-left">Atalhos de teclado</span>
                  <kbd className="rounded-md border border-on-surface/15 px-1.5 py-0.5 text-xs font-bold text-on-surface-variant">?</kbd>
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="px-2 py-2">
            <button
              type="button"
              onClick={() => {
                close();
                onLogout();
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-sm font-semibold text-error transition-colors hover:bg-error/10"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-xl">
                logout
              </span>
              Sair
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
