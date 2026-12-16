import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useLongPress } from './useLongPress';

type SelectableMobileItemProps = {
  as?: 'article' | 'li';
  className?: string;
  /** Linha pode ser selecionada (lote). */
  selectable: boolean;
  selected: boolean;
  /** Modo de seleção ligado: toque alterna a seleção em vez de abrir. */
  selectionMode: boolean;
  label?: string;
  onToggle: () => void;
  /** Toque normal (fora do modo de seleção). */
  onOpen?: () => void;
  children: ReactNode;
};

/**
 * Card/linha da lista no celular com seleção por toque longo: segurar ~450 ms entra no modo de
 * seleção marcando o item; no modo, um toque alterna. Fora dele o toque abre o item. Para teclado e
 * leitor de tela há um botão "Selecionar …" (visível ao receber foco).
 */
export function SelectableMobileItem({ as = 'article', className = '', selectable, selected, selectionMode, label, onToggle, onOpen, children }: SelectableMobileItemProps) {
  const longPress = useLongPress({ onLongPress: () => { if (!selected) onToggle(); }, disabled: !selectable });
  const Tag = as;
  const tapToggles = selectionMode && selectable;
  const activate = tapToggles ? onToggle : selectionMode ? undefined : onOpen;
  const interactive = Boolean(activate);

  return (
    <Tag
      {...(selectable ? longPress : {})}
      onClick={activate}
      onKeyDown={interactive ? (event: KeyboardEvent) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate?.();
        }
      } : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-selected={selectable && selectionMode ? selected : undefined}
      data-selected={selected || undefined}
      className={`relative ${selectable ? 'select-none [-webkit-touch-callout:none]' : ''} ${interactive ? 'cursor-pointer' : ''} ${selected ? '!border-primary !bg-primary/12 ring-1 ring-primary/60' : ''} ${selectionMode && !selected && selectable ? 'opacity-90' : ''} ${className}`}
    >
      {selected ? (
        <span aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1.5 z-[1] grid h-6 w-6 place-items-center rounded-full bg-primary text-on-primary shadow">
          <span className="material-symbols-outlined !text-[16px] leading-none" style={{ fontVariationSettings: "'FILL' 1, 'wght' 700" }}>check</span>
        </span>
      ) : null}
      {selectable && !selectionMode ? (
        <button
          type="button"
          onClick={(event) => { event.stopPropagation(); onToggle(); }}
          className="sr-only focus:not-sr-only focus:absolute focus:right-1 focus:top-1 focus:z-10 focus:rounded-lg focus:bg-primary focus:px-2 focus:py-1 focus:text-xs focus:font-bold focus:text-on-primary"
        >
          {label ? `Selecionar ${label}` : 'Selecionar'}
        </button>
      ) : null}
      {children}
    </Tag>
  );
}

/**
 * Enquanto o modo de seleção está ligado, o botão Voltar do aparelho/navegador sai do modo em vez de
 * sair da página: empilha uma entrada no histórico e a consome ao sair.
 */
export function useBackButtonExit(active: boolean, onExit: () => void) {
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  useEffect(() => {
    if (!active || typeof window === 'undefined') return undefined;
    let poppedByUser = false;
    window.history.pushState({ ...(window.history.state ?? {}), selecaoLote: true }, '');
    function onPop() {
      poppedByUser = true;
      exitRef.current();
    }
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!poppedByUser && (window.history.state as { selecaoLote?: boolean } | null)?.selecaoLote) window.history.back();
    };
  }, [active]);
}

type SelectionContextBarProps = {
  count: number;
  allSelected: boolean;
  canSelectAll: boolean;
  onSelectAll: () => void;
  onCancel: () => void;
};

/** Barra contextual do modo de seleção (celular): "N selecionados", Selecionar todos e Cancelar. */
export function SelectionContextBar({ count, allSelected, canSelectAll, onSelectAll, onCancel }: SelectionContextBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Seleção"
      data-testid="selection-context-bar"
      className="sticky top-(--shell-header-h) z-20 flex h-14 items-center gap-1 border-b border-l-4 border-on-surface/10 border-l-primary bg-surface-container-high px-1.5 text-on-surface shadow-[0_6px_12px_-8px_rgba(0,0,0,0.35)]"
    >
      <button
        type="button"
        aria-label="Cancelar seleção"
        onClick={onCancel}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-on-surface-variant hover:bg-on-surface/10 hover:text-on-surface"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-xl">close</span>
      </button>
      <span aria-live="polite" className="min-w-0 flex-1 truncate text-sm font-bold text-primary">
        {count} {count === 1 ? 'selecionado' : 'selecionados'}
      </span>
      {canSelectAll ? (
        <button
          type="button"
          onClick={onSelectAll}
          disabled={allSelected}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-primary hover:bg-primary/10 disabled:opacity-50"
        >
          <span aria-hidden="true" className="material-symbols-outlined !text-[18px] leading-none">checklist</span>
          Selecionar todos
        </button>
      ) : null}
    </div>
  );
}
