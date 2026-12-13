import type { ReactNode } from 'react';
import { Button } from '../ui/Button';

export type EmptyStateAction = { label: string; onClick?: () => void; to?: string; icon?: string };

type EmptyStateProps = {
  title: string;
  description?: ReactNode;
  /** Nome do ícone Material Symbols (ou um ícone pronto). */
  icon?: string | ReactNode;
  action?: EmptyStateAction;
  /** `compact` para dentro de tabelas/cards; `page` ocupa a área da página. */
  size?: 'compact' | 'page';
  testId?: string;
};

/**
 * Estado vazio único do app (UX-W-18): frase específica, orientação do que fazer e, quando
 * fizer sentido, um botão primário para o primeiro passo.
 */
export function EmptyState({ title, description, icon = 'inbox', action, size = 'compact', testId = 'empty-state' }: EmptyStateProps) {
  const actionIcon = action?.icon ?? 'add';
  return (
    <div
      data-testid={testId}
      className={`flex flex-col items-center justify-center text-center ${
        size === 'page' ? 'min-h-[320px] rounded-3xl border border-outline-variant/10 bg-surface-container-low p-8' : 'px-6 py-12'
      }`}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-on-surface/10 bg-surface-container text-primary">
        {typeof icon === 'string' ? (
          <span aria-hidden="true" className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
            {icon}
          </span>
        ) : (
          icon
        )}
      </div>
      {size === 'page' ? (
        <h2 className="font-headline text-xl font-bold text-on-surface">{title}</h2>
      ) : (
        <p className="font-headline text-base font-bold text-on-surface">{title}</p>
      )}
      {description ? <p className="mt-1 max-w-md text-sm text-on-surface-variant">{description}</p> : null}
      {action ? (
        action.to ? (
          <Button to={action.to} className="mt-5" icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">{actionIcon}</span>}>
            {action.label}
          </Button>
        ) : (
          <Button type="button" className="mt-5" onClick={action.onClick} icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">{actionIcon}</span>}>
            {action.label}
          </Button>
        )
      ) : null}
    </div>
  );
}
