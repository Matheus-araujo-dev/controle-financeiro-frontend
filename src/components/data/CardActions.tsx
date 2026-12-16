import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActionMenuSurface } from './ActionMenuSurface';

/** Acima disso, os ícones de ação do card viram um menu "⋯" (PROD-11). */
const MAX_INLINE_ACTIONS = 2;

/**
 * Ações de um card de listagem no celular. Até duas ficam visíveis; com mais, um botão "⋯" de 44 px
 * abre um menu com cada ação nomeada (o rótulo vem do `aria-label` do ícone), em vez de 3–4 ícones
 * lado a lado que levam a toques errados.
 */
export function CardActions({ children }: { children: ReactNode }) {
  const inlineRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const menuId = useId();

  useLayoutEffect(() => {
    if (collapsed || !inlineRef.current) return;
    const count = inlineRef.current.querySelectorAll('button, a[href]').length;
    if (count > MAX_INLINE_ACTIONS) setCollapsed(true);
  }, [collapsed, children]);

  if (!collapsed) {
    return (
      <div ref={inlineRef} className="flex shrink-0 items-center gap-2">
        {children}
      </div>
    );
  }

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Ações"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="grid h-11 w-11 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-on-surface/5 hover:text-on-surface"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-xl">more_horiz</span>
      </button>
      <ActionMenuSurface
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={buttonRef}
        id={menuId}
        role="group"
        label="Ações"
        // Fecha depois que a ação escolhida trata o clique.
        onClickInside={() => setTimeout(() => setOpen(false), 0)}
      >
        {children}
      </ActionMenuSurface>
    </div>
  );
}
