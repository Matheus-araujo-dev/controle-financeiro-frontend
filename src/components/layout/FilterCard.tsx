import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { Button } from '../ui/Button';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';

interface FilterCardProps {
  children: ReactNode;
  className?: string;
  onClear?: () => void;
  /** Quantidade de filtros ativos, exibida no botão do mobile (PROD-05/PROD-09). */
  activeCount?: number;
}

/**
 * No desktop os filtros ficam num card inline; no mobile, num bottom sheet. Os `children`
 * são montados uma única vez, no modo vigente (BUG-37): antes ficavam duplicados (card oculto
 * + sheet), com `id`s repetidos e listeners em dobro.
 */
export function FilterCard({ children, className = '', onClear, activeCount = 0 }: FilterCardProps) {
  const compact = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const [open, setOpen] = useState(false);
  const sheetOpen = compact && open;

  // Ao girar o aparelho/alargar a janela com o sheet aberto, ele fecha em vez de reaparecer depois.
  useEffect(() => {
    if (!compact) setOpen(false);
  }, [compact]);

  useEffect(() => {
    if (!sheetOpen) return undefined;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [sheetOpen]);

  if (!compact) {
    return (
      <div className={`bg-surface-container-low rounded-3xl border border-white/5 p-5 ${className}`}>
        {children}
        {onClear && (
          <div className="flex justify-end mt-3 pt-3 border-t border-white/5">
            <button
              type="button"
              onClick={onClear}
              className="flex min-h-11 items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-white transition-colors"
            >
              <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '15px', lineHeight: 1 }}>filter_list_off</span>
              Limpar filtros
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={activeCount > 0 ? `Filtros (${activeCount} ativo${activeCount > 1 ? 's' : ''})` : 'Filtros'}
        className="flex items-center gap-2 h-11 px-4 rounded-xl bg-surface-container-low border border-white/8 text-sm font-semibold text-on-surface-variant hover:text-white transition-colors"
      >
        <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '18px', lineHeight: 1 }}>tune</span>
        Filtros
        {activeCount > 0 ? (
          <span aria-hidden="true" className="grid h-5 min-w-5 place-items-center rounded-full bg-primary/20 px-1.5 text-[11px] font-bold text-primary">
            {activeCount}
          </span>
        ) : null}
      </button>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="flex items-center gap-1 h-11 px-3 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-white transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '16px', lineHeight: 1 }}>filter_list_off</span>
          Limpar
        </button>
      )}

      {sheetOpen && createPortal(
        <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Filtros">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm motion-reduce:backdrop-blur-none"
            onClick={() => setOpen(false)}
          />
          <div className="absolute bottom-0 left-0 right-0 bg-surface rounded-t-3xl border-t border-white/10 shadow-2xl max-h-[85dvh] flex flex-col">
            {/* Header fixo */}
            <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-white/5 shrink-0">
              <h3 className="font-headline font-bold text-base m-0 flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-primary"
                  style={{ fontSize: '20px', lineHeight: 1 }}
                >tune</span>
                Filtros
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar filtros"
                className="flex items-center justify-center w-11 h-11 -mr-2 rounded-lg hover:bg-white/5 transition-colors"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: '20px' }}>close</span>
              </button>
            </div>
            {/* Conteúdo rolável */}
            <div className="overflow-y-auto overscroll-contain p-5 flex-1">
              {children}
            </div>
            {/* Rodapé fixo */}
            <div className="px-5 pb-safe-6 pt-3 border-t border-white/5 shrink-0 bg-surface flex gap-3">
              {onClear && (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  className="flex-1"
                  onClick={() => { onClear(); setOpen(false); }}
                >
                  Limpar filtros
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                size="lg"
                className={onClear ? 'flex-1' : 'w-full'}
                onClick={() => setOpen(false)}
              >
                Aplicar filtros
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

interface FilterFieldProps {
  label: string;
  children: ReactNode;
}

/**
 * Rótulo de um filtro. Os controles são variados (ComboBox, DateInput, input), então o rótulo
 * nomeia o grupo (`role="group"` + `aria-labelledby`) em vez de depender de `htmlFor`.
 */
export function FilterField({ label, children }: FilterFieldProps) {
  const labelId = useId();
  return (
    <div className="space-y-1.5" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1">
        {label}
      </span>
      {children}
    </div>
  );
}

interface FilterInputWrapperProps {
  icon?: ReactNode;
  children: ReactNode;
}

export function FilterInputWrapper({ icon, children }: FilterInputWrapperProps) {
  return (
    <div className="flex h-11 items-center gap-2 rounded-2xl bg-surface-container px-3">
      {icon && <span className="shrink-0 text-sm text-on-surface-variant">{icon}</span>}
      {children}
    </div>
  );
}

export const filterInputClass =
  'bg-transparent border-none text-sm text-white w-full focus:outline-none placeholder:text-on-surface-variant/50';

export const filterSelectClass =
  'appearance-none bg-transparent border-none text-sm text-white w-full focus:outline-none cursor-pointer';
