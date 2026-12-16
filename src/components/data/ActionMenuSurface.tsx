import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';

type ActionMenuSurfaceProps = {
  open: boolean;
  onClose: () => void;
  /** Botão que abre o menu (âncora do dropdown no desktop). */
  anchorRef: RefObject<HTMLElement | null>;
  id?: string;
  role?: 'menu' | 'group';
  label: string;
  onClickInside?: () => void;
  children: ReactNode;
};

const GAP = 4;

/** Eventos do portal sobem pela árvore React até o card: não podem abrir/selecionar o item. */
const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

/**
 * Superfície de um menu de ações, sempre num portal em `document.body` para nunca ser cortada pelo
 * contêiner da lista. No celular vira folha inferior (bottom sheet) de largura total, com fundo
 * escurecido, respeitando a área segura; fecha ao tocar fora, com Esc ou com o Voltar. No desktop é um
 * dropdown ancorado no botão que vira para cima quando não cabe abaixo.
 */
export function ActionMenuSurface({ open, onClose, anchorRef, id, role = 'menu', label, onClickInside, children }: ActionMenuSurfaceProps) {
  const compact = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    if (!open || compact) return;
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const a = anchor.getBoundingClientRect();
    const h = panel.offsetHeight;
    const w = panel.offsetWidth;
    const below = a.bottom + GAP + h <= window.innerHeight;
    const top = below || a.top - GAP - h < 0 ? a.bottom + GAP : a.top - GAP - h;
    const left = Math.max(8, Math.min(a.right - w, window.innerWidth - w - 8));
    setPos({ top: top + window.scrollY, left: left + window.scrollX });
  }, [open, compact, anchorRef]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      closeRef.current();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeRef.current();
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, anchorRef]);

  // Voltar do aparelho fecha a folha em vez de sair da página.
  useEffect(() => {
    if (!open || !compact) return undefined;
    let popped = false;
    window.history.pushState({ ...(window.history.state ?? {}), menuAcoes: true }, '');
    function onPop() {
      popped = true;
      closeRef.current();
    }
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!popped && (window.history.state as { menuAcoes?: boolean } | null)?.menuAcoes) window.history.back();
    };
  }, [open, compact]);

  if (!open || typeof document === 'undefined') return null;

  if (compact) {
    return createPortal(
      <div className="fixed inset-0 z-[60] flex flex-col justify-end" data-testid="action-sheet" onPointerDown={stop} onClick={stop} onKeyDown={stop}>
        <div aria-hidden="true" className="absolute inset-0 bg-black/40" onClick={onClose} />
        <div
          ref={panelRef}
          id={id}
          role={role}
          aria-label={label}
          onClick={onClickInside}
          className="card-actions-menu relative grid gap-0.5 rounded-t-3xl border-t border-on-surface/10 bg-surface-container-high px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl"
        >
          <div aria-hidden="true" className="mx-auto mb-1 h-1 w-10 rounded-full bg-on-surface/20" />
          {children}
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div
      ref={panelRef}
      id={id}
      role={role}
      aria-label={label}
      onClick={onClickInside}
      data-testid="action-dropdown"
      onPointerDown={stop}
      onKeyDown={stop}
      style={{ position: 'absolute', top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      className="card-actions-menu z-[60] grid min-w-52 gap-0.5 rounded-2xl border border-on-surface/10 bg-surface-container-high p-1 shadow-xl"
    >
      {children}
    </div>,
    document.body
  );
}
