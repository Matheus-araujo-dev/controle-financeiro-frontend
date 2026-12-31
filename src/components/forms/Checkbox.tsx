import type { InputHTMLAttributes, ReactNode } from 'react';

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'children'> & {
  children?: ReactNode;
  /** Classes do rótulo (o `<label>` que envolve caixa e texto). */
  className?: string;
};

/**
 * Caixa de seleção do app: caixa nativa com aparência própria (dourado do tema, não o azul do
 * sistema), espaço fixo até o texto e alinhada à primeira linha quando o rótulo quebra.
 */
export function Checkbox({ children, className = '', disabled, ...inputProps }: CheckboxProps) {
  return (
    <label
      className={`inline-flex max-w-full items-start gap-3 text-sm leading-6 text-on-surface ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      } ${className}`}
    >
      <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
        <input
          type="checkbox"
          disabled={disabled}
          className="peer size-5 cursor-[inherit] appearance-none rounded-md border-2 border-on-surface/30 bg-surface-container transition-colors checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          {...inputProps}
        />
        <span
          aria-hidden="true"
          className="material-symbols-outlined pointer-events-none absolute text-base font-bold leading-none text-on-primary opacity-0 peer-checked:opacity-100"
        >
          check
        </span>
      </span>
      {children ? <span className="min-w-0">{children}</span> : null}
    </label>
  );
}
