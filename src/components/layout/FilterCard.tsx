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
  /**
   * Filtro principal (normalmente a busca), sempre visível — inclusive no celular, fora do sheet.
   * Quando informado, os demais filtros ficam recolhidos em "Mais filtros" no desktop (PROD-05).
   */
  primary?: ReactNode;
  /** Ação extra na linha dos filtros (ex.: "Visões"), em vez de uma linha só para ela. */
  toolbar?: ReactNode;
  /** Filtros ativos em forma de chips removíveis (PROD-05/UX-W-14). */
  chips?: FilterChip[];
}

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Lembra se o usuário deixa "Mais filtros" aberto (preferência de quem filtra muito). */
export const EXPANDED_STORAGE_KEY = 'filter-card-expanded';

function readExpandedPreference() {
  try {
    return localStorage.getItem(EXPANDED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function FilterChips({ chips }: { chips: FilterChip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Filtros ativos" className="m-0 flex list-none flex-wrap gap-2 p-0">
      {chips.map((chip) => (
        <li key={chip.key}>
          <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/20 bg-primary/10 pl-3 text-xs font-semibold text-primary">
            <span className="truncate" title={chip.label}>{chip.label}</span>
            <button
              type="button"
              onClick={chip.onRemove}
              aria-label={`Remover filtro ${chip.label}`}
              className="tap-44 grid size-8 shrink-0 place-items-center rounded-full hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '16px', lineHeight: 1 }}>close</span>
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * No desktop os filtros ficam num card inline; no mobile, num bottom sheet. Os `children`
 * são montados uma única vez, no modo vigente (BUG-37): antes ficavam duplicados (card oculto
 * + sheet), com `id`s repetidos e listeners em dobro.
 */
export function FilterCard({ children, className = '', onClear, activeCount = 0, primary, toolbar, chips = [] }: FilterCardProps) {
  const compact = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const [open, setOpen] = useState(false);
  const [expanded, setExpandedState] = useState(readExpandedPreference);
  const collapsible = primary !== undefined;
  const moreId = useId();

  function setExpanded(value: boolean) {
    setExpandedState(value);
    try {
      localStorage.setItem(EXPANDED_STORAGE_KEY, value ? '1' : '0');
    } catch {
      // Sem storage (modo privado): a preferência vale só nesta tela.
    }
  }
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
      <div className={`bg-surface-container-low rounded-3xl border border-on-surface/5 p-5 space-y-4 ${className}`}>
        {collapsible ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">{primary}</div>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={moreId}
              onClick={() => setExpanded(!expanded)}
              className="flex h-11 items-center gap-2 rounded-xl border border-on-surface/8 px-4 text-sm font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
            >
              <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '18px', lineHeight: 1 }}>tune</span>
              Mais filtros
              {activeCount > 0 ? (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary/20 px-1.5 text-[11px] font-bold text-primary">
                  {activeCount}
                </span>
              ) : null}
              <span aria-hidden="true" className={`material-symbols-outlined transition-transform ${expanded ? 'rotate-180' : ''}`} style={{ fontSize: '18px', lineHeight: 1 }}>expand_more</span>
            </button>
            {toolbar}
          </div>
        ) : toolbar ? <div className="flex justify-end">{toolbar}</div> : null}
        {!collapsible || expanded ? <div id={collapsible ? moreId : undefined}>{children}</div> : null}
        <FilterChips chips={chips} />
        {onClear && (
          <div className="flex justify-end pt-3 border-t border-on-surface/5">
            <button
              type="button"
              onClick={onClear}
              className="flex min-h-11 items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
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
    <div className={`space-y-3 ${className}`}>
    {primary ? <div>{primary}</div> : null}
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={activeCount > 0 ? `Filtros (${activeCount} ativo${activeCount > 1 ? 's' : ''})` : 'Filtros'}
        className="flex items-center gap-2 h-11 px-4 rounded-xl bg-surface-container-low border border-on-surface/8 text-sm font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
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
          className="flex items-center gap-1 h-11 px-3 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '16px', lineHeight: 1 }}>filter_list_off</span>
          Limpar
        </button>
      )}
      {toolbar ? <div className="ml-auto">{toolbar}</div> : null}

      {sheetOpen && createPortal(
        <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Filtros">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm motion-reduce:backdrop-blur-none"
            onClick={() => setOpen(false)}
          />
          <div className="absolute bottom-0 left-0 right-0 bg-surface rounded-t-3xl border-t border-on-surface/10 shadow-2xl max-h-[85dvh] flex flex-col">
            {/* Header fixo */}
            <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-on-surface/5 shrink-0">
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
                className="flex items-center justify-center w-11 h-11 -mr-2 rounded-lg hover:bg-on-surface/5 transition-colors"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: '20px' }}>close</span>
              </button>
            </div>
            {/* Conteúdo rolável */}
            <div className="overflow-y-auto overscroll-contain p-5 flex-1">
              {children}
            </div>
            {/* Rodapé fixo */}
            <div className="px-5 pb-safe-6 pt-3 border-t border-on-surface/5 shrink-0 bg-surface flex gap-3">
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
    <FilterChips chips={chips} />
    </div>
  );
}

interface FilterFieldProps {
  label: string;
  children: ReactNode;
}

/**
 * Rótulo visual de um filtro. Os controles são variados (ComboBox, DateInput, input) e cada um
 * recebe o próprio `aria-label`; o rótulo é um `span` (não um `<label>` órfão sem `htmlFor`).
 */
export function FilterField({ label, children }: FilterFieldProps) {
  return (
    <div className="space-y-1.5">
      <span className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1">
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
  'bg-transparent border-none text-sm text-on-surface w-full focus:outline-none placeholder:text-on-surface-variant/50';

export const filterSelectClass =
  'appearance-none bg-transparent border-none text-sm text-on-surface w-full focus:outline-none cursor-pointer';
