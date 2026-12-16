import type { ReactNode } from 'react';

export type InlineAlertTone = 'error' | 'warning' | 'success' | 'neutral';

const toneClass: Record<InlineAlertTone, string> = {
  error: 'border-error/20 bg-error/10 text-error',
  warning: 'border-warning/20 bg-warning/8 text-warning',
  success: 'border-primary/20 bg-primary/8 text-primary',
  neutral: 'border-on-surface/10 bg-surface-container text-on-surface-variant'
};

type InlineAlertProps = {
  /** Nome do ícone Material Symbols (ex.: "error", "lock"). */
  icon: string;
  tone?: InlineAlertTone;
  role?: 'alert' | 'status';
  className?: string;
  children: ReactNode;
};

/**
 * Aviso curto de uma linha ou mais. Ícone e texto ficam centralizados na vertical: o ícone tem caixa
 * do tamanho da linha do texto (h-4/leading-none), então numa linha só os dois ficam alinhados e,
 * com várias linhas, o ícone acompanha a primeira.
 */
export function InlineAlert({ icon, tone = 'neutral', role, className = '', children }: InlineAlertProps) {
  return (
    <div role={role} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${toneClass[tone]} ${className}`}>
      <span
        aria-hidden="true"
        className="material-symbols-outlined grid h-4 w-4 shrink-0 place-items-center self-center !text-base !leading-none"
        style={{ fontVariationSettings: "'FILL' 1" }}
      >
        {icon}
      </span>
      <p className="m-0 min-w-0 flex-1 text-xs font-bold leading-4">{children}</p>
    </div>
  );
}
