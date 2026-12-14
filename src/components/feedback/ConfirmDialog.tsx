import { createPortal } from 'react-dom';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button, type ButtonVariant } from '../ui/Button';
import { useModalLayer } from '../../shared/modal-stack';

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  body: ReactNode;
  children?: ReactNode;
  eyebrow?: string;
  icon?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
  /** Mantém o botão de confirmar desabilitado (ex.: confirmação digitada ainda não confere). */
  confirmDisabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({
  open,
  title,
  body,
  children,
  eyebrow = 'Confirmação',
  icon = 'help',
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  confirmVariant = 'primary',
  loading = false,
  confirmDisabled = false,
  onClose,
  onConfirm
}: ConfirmDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const isTopModal = useModalLayer(open);
  // O efeito de foco/scroll-lock depende só de `open`: com `onClose` inline ou troca de
  // `loading`, re-executá-lo devolveria o foco ao gatilho e o levaria de volta ao 1º botão.
  const onCloseRef = useRef(onClose);
  const loadingRef = useRef(loading);
  useEffect(() => {
    onCloseRef.current = onClose;
    loadingRef.current = loading;
  });

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Move focus into the dialog on open
    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();

    // Trap focus within the dialog
    function handleKeyDown(event: KeyboardEvent) {
      // Só o modal do topo trata teclado (R2-FE-12).
      if (!dialogRef.current || !isTopModal()) return;

      if (event.key === 'Escape' && !loadingRef.current) {
        onCloseRef.current();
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

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, isTopModal]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 px-safe-4 py-8 backdrop-blur-sm"
      aria-hidden="false"
      onMouseDown={(event) => {
        if (!loading && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[calc(100dvh-4rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-outline-variant/10 bg-surface-container-low p-7 shadow-2xl">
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

        <div className="text-sm leading-6 text-on-surface-variant">{body}</div>

        {children ? <div className="mt-5 space-y-4">{children}</div> : null}

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" size="lg" className="rounded-2xl font-bold" disabled={loading} onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            size="lg"
            className="rounded-2xl font-black"
            loading={loading}
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
