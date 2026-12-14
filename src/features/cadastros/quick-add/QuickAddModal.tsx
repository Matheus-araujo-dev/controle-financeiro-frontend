import { createPortal } from 'react-dom';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { useModalLayer } from '../../../shared/modal-stack';

type QuickAddModalProps = {
  open: boolean;
  title: string;
  eyebrow?: string;
  icon?: string;
  children: ReactNode;
  error?: string;
  loading?: boolean;
  submitDisabled?: boolean;
  submitLabel?: string;
  isDirty?: boolean;
  onClose: () => void;
  onSubmit: () => void;
};

export function QuickAddModal({
  open,
  title,
  eyebrow = 'Cadastro rápido',
  icon = 'add_circle',
  children,
  error,
  loading = false,
  submitDisabled = false,
  submitLabel = 'Confirmar Cadastro',
  isDirty = false,
  onClose,
  onSubmit
}: QuickAddModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLFormElement>(null);
  const onCloseRef = useRef(onClose);
  const [confirmClose, setConfirmClose] = useState(false);
  const isTopModal = useModalLayer(open);
  const canSubmit = !submitDisabled && !loading;

  useEffect(() => { onCloseRef.current = onClose; });

  // Scroll lock + initial focus — only re-runs when open changes, not on every render.
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  // Keyboard handler — uses ref so it stays stable without re-subscribing on every render.
  const isDirtyRef = useRef(isDirty);
  useEffect(() => { isDirtyRef.current = isDirty; });

  const handleClose = useCallback(() => {
    if (isDirtyRef.current) {
      setConfirmClose(true);
    } else {
      onCloseRef.current();
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      // Só o modal do topo trata teclado (R2-FE-12).
      if (!dialogRef.current || !isTopModal()) return;

      if (event.key === 'Escape' && !loading) {
        handleClose();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, handleClose, isTopModal]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-safe-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (!loading && event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <form
        ref={dialogRef}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        // Enter num campo e Ctrl/Cmd+Enter confirmam o cadastro (R2-FE-11). O evento não sobe pela
        // árvore do React até o formulário que abriu o modal.
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (canSubmit) onSubmit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && canSubmit && isTopModal()) {
            event.preventDefault();
            onSubmit();
          }
        }}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-3xl border border-outline-variant/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-on-surface/5 bg-surface-container text-primary shadow">
            <span aria-hidden="true" className="material-symbols-outlined text-2xl">
              {icon}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">{eyebrow}</p>
            <h3 id={titleId} className="font-headline text-lg font-bold text-on-surface">{title}</h3>
          </div>
        </div>

        <div className="space-y-4">{children}</div>

        {error ? (
          <div role="alert" className="mt-5 flex items-center gap-3 rounded-2xl border border-error/20 bg-error/10 p-4 text-error">
            <span aria-hidden="true" className="material-symbols-outlined text-sm">
              warning
            </span>
            <p className="text-xs font-bold">{error}</p>
          </div>
        ) : null}

        {confirmClose ? (
          <div className="mt-5 rounded-2xl border border-warning/20 bg-warning/8 p-4 space-y-3">
            <p className="text-sm font-bold text-on-surface">Descartar dados não salvos?</p>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmClose(false)}>Continuar editando</Button>
              <Button type="button" size="sm" onClick={() => { setConfirmClose(false); onCloseRef.current(); }}>Descartar</Button>
            </div>
          </div>
        ) : null}

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" size="lg" className="rounded-2xl font-bold" onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" size="lg" className="rounded-2xl font-black" loading={loading} disabled={submitDisabled || loading}>
            {loading ? 'Salvando...' : submitLabel}
          </Button>
        </div>
      </form>
    </div>,
    document.body
  );
}
