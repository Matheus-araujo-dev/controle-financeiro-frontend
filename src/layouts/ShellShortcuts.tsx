import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import type { NavItem } from '../constants/navigation';
import { ChoiceDialog } from '../components/feedback/ChoiceDialog';
import { hasOpenModal, useModalLayer } from '../shared/modal-stack';
import { openQuickLaunch } from '../store/quick-launch-store';

/** Destinos de "G depois outra tecla". */
const GO_TO_SHORTCUTS: Array<{ key: string; path: string; label: string }> = [
  { key: 'd', path: '/dashboard', label: 'Dashboard' },
  { key: 'p', path: '/contas-pagar', label: 'Contas a pagar' },
  { key: 'r', path: '/contas-receber', label: 'Contas a receber' },
  { key: 'e', path: '/movimentacoes', label: 'Movimentações' },
  { key: 'f', path: '/faturas', label: 'Faturas' }
];

const GO_TO_WINDOW_MS = 1500;
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');
const MOD_LABEL = isMac ? '⌘' : 'Ctrl';

const SHORTCUT_HELP: Array<{ keys: string[]; description: string }> = [
  { keys: ['N'], description: 'Abrir o lançamento rápido' },
  { keys: [MOD_LABEL, 'Enter'], description: 'Salvar o lançamento rápido ou o cadastro rápido aberto' },
  { keys: ['/'], description: 'Ir para a busca da lista' },
  { keys: [MOD_LABEL, 'K'], description: 'Ir para qualquer tela pelo nome' },
  ...GO_TO_SHORTCUTS.map((item) => ({ keys: ['G', item.key.toUpperCase()], description: `Ir para ${item.label}` })),
  { keys: ['J'], description: 'Na revisão de fatura: próximo item (K ou as setas também navegam)' },
  { keys: ['X'], description: 'Na revisão de fatura: marcar ou desmarcar o item' },
  { keys: [MOD_LABEL, 'Enter'], description: 'Na revisão de fatura: confirmar os itens prontos marcados' },
  { keys: ['Esc'], description: 'Fechar o diálogo ou painel aberto' },
  { keys: ['?'], description: 'Mostrar esta lista de atalhos' }
];

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function focusListSearch() {
  const candidates = document.querySelectorAll<HTMLInputElement>(
    'main input[type="search"], main input[data-list-search], main input[placeholder^="Buscar"]'
  );
  const field = Array.from(candidates).find((input) => !input.disabled && input.getClientRects().length > 0) ?? candidates[0];
  if (!field) return false;
  field.focus();
  field.select?.();
  return true;
}

type PaletteEntry = { id: string; label: string; icon: string; run: () => void };

function CommandPalette({ open, entries, onClose }: { open: boolean; entries: PaletteEntry[]; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const isTop = useModalLayer(open);
  const filtered = useMemo(() => {
    const term = normalize(query.trim());
    return term ? entries.filter((entry) => normalize(entry.label).includes(term)) : entries;
  }, [entries, query]);
  const active = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => previous?.focus?.();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, listId]);

  if (!open) return null;

  function choose(entry: PaletteEntry | undefined) {
    if (!entry) return;
    onClose();
    entry.run();
  }

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-start justify-center bg-black/60 p-safe-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ir para"
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-on-surface/10 bg-surface-container-low shadow-2xl"
        onKeyDown={(event) => {
          if (!isTop()) return;
          if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
          if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(filtered.length ? (active + 1) % filtered.length : 0); }
          if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(filtered.length ? (active - 1 + filtered.length) % filtered.length : 0); }
          if (event.key === 'Enter') { event.preventDefault(); choose(filtered[active]); }
        }}
      >
        <div className="flex items-center gap-3 border-b border-on-surface/8 px-4">
          <span aria-hidden="true" className="material-symbols-outlined text-xl text-on-surface-variant">search</span>
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={filtered.length ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            aria-label="Buscar tela ou ação"
            placeholder="Digite o nome da tela…"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
            className="min-h-14 min-w-0 flex-1 bg-transparent text-base text-on-surface outline-none placeholder:text-outline/60"
          />
          <kbd className="rounded-md border border-on-surface/15 px-1.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">Esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label="Telas e ações" className="max-h-[50vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li role="presentation" className="px-3 py-6 text-center text-sm text-on-surface-variant">Nenhuma tela encontrada.</li>
          ) : (
            filtered.map((entry, index) => (
              <li
                key={entry.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(entry)}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 text-sm ${
                  index === active ? 'bg-primary/12 font-semibold text-primary' : 'text-on-surface'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-xl">{entry.icon}</span>
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>,
    document.body
  );
}

type ShellShortcutsProps = {
  /** Telas que o usuário pode abrir (já filtradas pelo papel). */
  items: NavItem[];
  helpOpen: boolean;
  onHelpOpenChange: (open: boolean) => void;
};

/**
 * Atalhos globais de teclado do shell (S5): N, /, ?, G + tecla e Ctrl/Cmd+K. Ficam suspensos
 * enquanto o foco está num campo de texto ou há um modal aberto.
 */
export function ShellShortcuts({ items, helpOpen, onHelpOpenChange }: ShellShortcutsProps) {
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const goToUntil = useRef(0);
  const allowedPaths = useMemo(() => new Set(items.flatMap((item) => [item.key, ...(item.aliases ?? [])])), [items]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === 'k') {
        if (hasOpenModal()) return;
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target) || hasOpenModal()) return;

      const now = Date.now();
      if (now <= goToUntil.current) {
        goToUntil.current = 0;
        const destination = GO_TO_SHORTCUTS.find((item) => item.key === key);
        if (destination && allowedPaths.has(destination.path)) {
          event.preventDefault();
          navigate(destination.path);
        }
        return;
      }

      if (key === 'g') {
        goToUntil.current = now + GO_TO_WINDOW_MS;
      } else if (key === 'n') {
        event.preventDefault();
        openQuickLaunch();
      } else if (key === '/') {
        if (focusListSearch()) event.preventDefault();
      } else if (key === '?') {
        event.preventDefault();
        onHelpOpenChange(true);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [allowedPaths, navigate, onHelpOpenChange]);

  const entries = useMemo<PaletteEntry[]>(
    () => [
      { id: 'acao:pagar', label: 'Lançar conta a pagar', icon: 'add_circle', run: () => openQuickLaunch({ tipo: 'pagar' }) },
      { id: 'acao:receber', label: 'Lançar conta a receber', icon: 'add_circle', run: () => openQuickLaunch({ tipo: 'receber' }) },
      ...(allowedPaths.has('/contas-pagar') ? [{ id: '/contas-pagar', label: 'Contas a pagar', icon: 'arrow_upward', run: () => navigate('/contas-pagar') }] : []),
      ...(allowedPaths.has('/contas-receber') ? [{ id: '/contas-receber', label: 'Contas a receber', icon: 'arrow_downward', run: () => navigate('/contas-receber') }] : []),
      ...items.map((item) => ({ id: item.key, label: item.label, icon: item.icon, run: () => navigate(item.key) }))
    ],
    [allowedPaths, items, navigate]
  );

  return (
    <>
      <CommandPalette key={paletteOpen ? 'open' : 'closed'} open={paletteOpen} entries={entries} onClose={() => setPaletteOpen(false)} />
      <ChoiceDialog
        open={helpOpen}
        title="Atalhos de teclado"
        description="Funcionam fora de campos de texto e com nenhum diálogo aberto."
        icon="bolt"
        closeLabel="Fechar"
        onClose={() => onHelpOpenChange(false)}
      >
        <dl className="mb-6 grid gap-2">
          {SHORTCUT_HELP.map((shortcut) => (
            <div key={shortcut.description} className="flex items-center justify-between gap-4 text-sm">
              <dt className="text-on-surface">{shortcut.description}</dt>
              <dd className="m-0 flex shrink-0 items-center gap-1">
                {shortcut.keys.map((keyLabel, index) => (
                  <span key={keyLabel} className="flex items-center gap-1">
                    {index > 0 ? <span aria-hidden="true" className="text-xs text-on-surface-variant">{shortcut.keys[0] === 'G' ? 'depois' : '+'}</span> : null}
                    <kbd className="min-w-7 rounded-md border border-on-surface/15 bg-surface-container px-1.5 py-0.5 text-center text-xs font-bold text-on-surface">{keyLabel}</kbd>
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </ChoiceDialog>
    </>
  );
}
