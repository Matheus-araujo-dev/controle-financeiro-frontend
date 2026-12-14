import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useModalLayer } from '../../shared/modal-stack';
import { Button, type ButtonVariant } from '../ui/Button';

export type ChoiceDialogTone = 'danger' | 'warning' | 'primary';

export type ChoiceDialogAction = {
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
};

type ChoiceDialogProps = {
  open: boolean;
  title: string;
  description?: ReactNode;
  /** Material Symbol do ícone ao lado do título. */
  icon?: string;
  tone?: ChoiceDialogTone;
  /** Texto pequeno acima do título (ex.: "Possível duplicata"). */
  eyebrow?: string;
  /** Conteúdo entre a descrição e os botões (lista de diferenças, opções em cartão, alerta). */
  children?: ReactNode;
  /** Ações à direita do "Voltar", na ordem em que aparecem. */
  actions?: ChoiceDialogAction[];
  onClose: () => void;
  closeLabel?: string;
  /** Desabilita o "Voltar" e o Esc enquanto uma ação está em andamento. */
  busy?: boolean;
  size?: 'md' | 'lg';
  /** Classe da borda do painel (ex.: destaque de aviso). */
  panelBorderClassName?: string;
};

const toneClass: Record<ChoiceDialogTone, string> = {
  danger: 'bg-error/12 text-error',
  warning: 'bg-warning/12 text-warning',
  primary: 'bg-primary/12 text-primary',
};

/**
 * ARQ-03: casco único dos diálogos de escolha do formulário de conta (antes oito cópias do mesmo
 * markup em `SummarySidebar`, mais `DuplicateAlertModal` e `FaturaIndisponivelModal`).
 * Acrescenta o que as cópias não tinham: `role="dialog"`, título ligado por `aria-labelledby`,
 * foco inicial no diálogo e Esc para voltar.
 */
export function ChoiceDialog({
  open,
  title,
  description,
  icon = 'help',
  tone = 'primary',
  eyebrow,
  children,
  actions = [],
  onClose,
  closeLabel = 'Voltar',
  busy = false,
  size = 'lg',
  panelBorderClassName = 'border-on-surface/10',
}: ChoiceDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const isTopModal = useModalLayer(open);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && isTopModal()) onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, busy, isTopModal]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`w-full ${size === 'md' ? 'max-w-md' : 'max-w-lg'} rounded-3xl border ${panelBorderClassName} bg-surface-container-low p-7 shadow-2xl outline-none`}
      >
        <div className="mb-6 flex items-start gap-3">
          <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${toneClass[tone]}`}>
            <span aria-hidden="true" className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>{icon}</span>
          </div>
          <div>
            {eyebrow ? <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">{eyebrow}</p> : null}
            <h3 id={titleId} className="font-headline text-lg font-bold text-on-surface">{title}</h3>
            {description ? <div className="mt-1 text-sm text-on-surface-variant">{description}</div> : null}
          </div>
        </div>
        {children}
        <div className={actions.length > 0 ? 'flex flex-col gap-3 sm:flex-row sm:justify-end' : 'flex justify-end'}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            {closeLabel}
          </Button>
          {actions.map((action) => (
            <Button
              key={action.label}
              type="button"
              variant={action.variant ?? 'secondary'}
              onClick={action.onClick}
              loading={action.loading}
              disabled={action.disabled ?? action.loading}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
