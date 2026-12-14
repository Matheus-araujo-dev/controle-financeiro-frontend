import { useEffect, useId, useRef, useState } from 'react';
import { useSavedViews } from '../../hooks/useSavedViews';
import type { SavedView } from '../../hooks/useSavedViews';

const PAGINATION_KEYS = new Set(['page', 'pageSize', 'sortBy', 'sortDirection']);

interface SavedViewsDropdownProps {
  moduleKey: string;
  currentFilters: Record<string, unknown>;
  onLoadView: (filters: Record<string, unknown>) => void;
}

/**
 * Visões salvas (filtros nomeados) de uma listagem. Cada item tem dois botões irmãos — carregar
 * e excluir — com alvos de 44 px; a exclusão pede confirmação na própria linha e fica sempre
 * visível (no toque não existe hover). Esc fecha o painel e devolve o foco (R2-FE-17).
 */
export function SavedViewsDropdown({ moduleKey, currentFilters, onLoadView }: SavedViewsDropdownProps) {
  const { views, saveView, deleteView } = useSavedViews(moduleKey);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  function close(restoreFocus = true) {
    setOpen(false);
    setSaving(false);
    setConfirmingId(null);
    if (restoreFocus) triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      setSaving(false);
      setConfirmingId(null);
      triggerRef.current?.focus();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (saving) inputRef.current?.focus();
  }, [saving]);

  function handleSave() {
    const name = viewName.trim();
    if (!name) return;
    // Paginação e ordenação não fazem parte da visão salva.
    const filtersToSave = Object.fromEntries(
      Object.entries(currentFilters).filter(([key]) => !PAGINATION_KEYS.has(key))
    );
    saveView(name, filtersToSave);
    setViewName('');
    setSaving(false);
  }

  function handleLoad(view: SavedView) {
    onLoadView(view.filters);
    close();
  }

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? close(false) : setOpen(true))}
        className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
        aria-label="Visões salvas"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '16px', lineHeight: 1 }}>bookmarks</span>
        Visões
        {views.length > 0 && (
          <span aria-hidden="true" className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary/20 text-[10px] font-bold text-primary">
            {views.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[60]" aria-hidden="true" onClick={() => close(false)} />
          <div
            id={panelId}
            role="group"
            aria-labelledby={titleId}
            className="absolute right-0 top-full z-[61] mt-1 w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-on-surface/10 bg-surface-container shadow-2xl"
          >
            <div className="border-b border-on-surface/5 p-3">
              <h4 id={titleId} className="mb-2 text-xs font-bold uppercase tracking-widest text-on-surface-variant">
                Visões salvas
              </h4>
              {!saving ? (
                <button
                  type="button"
                  onClick={() => setSaving(true)}
                  className="flex min-h-11 w-full items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
                >
                  <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '14px' }}>add</span>
                  Salvar visão atual
                </button>
              ) : (
                <form
                  onSubmit={(e) => { e.preventDefault(); handleSave(); }}
                  className="flex gap-2"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    aria-label="Nome da visão"
                    value={viewName}
                    onChange={(e) => setViewName(e.target.value)}
                    placeholder="Nome da visão..."
                    className="h-11 min-w-0 flex-1 rounded-lg border border-on-surface/10 bg-surface px-3 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                    maxLength={50}
                  />
                  <button
                    type="submit"
                    disabled={!viewName.trim()}
                    className="h-11 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-40"
                  >
                    Salvar
                  </button>
                </form>
              )}
            </div>

            {views.length > 0 ? (
              <ul className="max-h-60 overflow-y-auto p-1.5">
                {views.map((view) => (
                  <li key={view.id} className="flex items-center gap-1 rounded-lg hover:bg-on-surface/5">
                    {confirmingId === view.id ? (
                      <>
                        <span className="min-w-0 flex-1 truncate px-3 text-sm text-on-surface">Excluir “{view.name}”?</span>
                        <button
                          type="button"
                          autoFocus
                          onClick={() => { deleteView(view.id); setConfirmingId(null); }}
                          aria-label={`Confirmar exclusão de ${view.name}`}
                          className="min-h-11 rounded-lg px-2 text-xs font-bold text-error hover:bg-error/10"
                        >
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          className="min-h-11 rounded-lg px-2 text-xs font-semibold text-on-surface-variant hover:bg-on-surface/10"
                        >
                          Manter
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleLoad(view)}
                          className="min-h-11 min-w-0 flex-1 truncate rounded-lg px-3 text-left text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          {view.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(view.id)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-on-surface/10 hover:text-error focus-visible:outline-2 focus-visible:outline-primary"
                          aria-label={`Excluir visão ${view.name}`}
                        >
                          <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '18px' }}>delete</span>
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-center text-xs text-on-surface-variant">
                Nenhuma visão salva ainda
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
