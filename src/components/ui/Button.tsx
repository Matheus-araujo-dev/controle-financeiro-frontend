import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const baseClass =
  // Ícones de fonte (material-symbols) com line-height 1 ficam centrados com o rótulo.
  'inline-flex items-center justify-center gap-2 rounded-xl [&_.material-symbols-outlined]:leading-none font-semibold whitespace-nowrap min-w-0 max-w-full transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 no-underline';

// O `!` vem de quando o reset de âncora do antd ficava fora de layer; hoje o antd está em
// `@layer antd` (UX-W-04) e o `!` só garante prioridade sobre `className` de quem usa o Button.
const variantClass: Record<ButtonVariant, string> = {
  primary: '!border !border-primary/40 !bg-primary/15 !text-primary hover:!bg-primary/25',
  secondary:
    '!border !border-on-surface/12 !bg-surface-container !text-on-surface hover:!border-on-surface/25 hover:!bg-surface-container-high',
  ghost: '!text-on-surface-variant hover:!bg-on-surface/5 hover:!text-on-surface',
  danger: '!border !border-error/40 !bg-error/10 !text-error hover:!bg-error/20'
};

const sizeClass: Record<ButtonSize, string> = {
  sm: 'h-10 px-3 text-xs',
  md: 'h-11 px-4 text-sm',
  lg: 'h-14 px-5 text-base'
};

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  className?: string;
  children?: ReactNode;
}

type ButtonElementProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { to?: undefined };

type LinkElementProps = CommonProps & {
  to: string;
  disabled?: boolean;
  title?: string;
  'aria-label'?: string;
};

export function Button(props: ButtonElementProps | LinkElementProps) {
  const { variant = 'primary', size = 'md', icon, iconRight, loading = false, className = '', children } = props;
  const classes = `${baseClass} ${variantClass[variant]} ${sizeClass[size]} ${className}`;
  const content = (
    <>
      {loading ? <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : icon}
      {children && <span className="truncate">{children}</span>}
      {iconRight}
    </>
  );

  if ('to' in props && props.to !== undefined) {
    // Como link, `disabled`/`loading` também bloqueiam a navegação e o foco (CC-03).
    const inactive = Boolean(props.disabled || loading);
    return (
      <Link
        to={props.to}
        className={`${classes} ${inactive ? 'pointer-events-none cursor-not-allowed opacity-60' : ''}`}
        aria-label={props['aria-label']}
        title={props.title}
        aria-disabled={inactive || undefined}
        aria-busy={loading || undefined}
        tabIndex={inactive ? -1 : undefined}
        onClick={inactive ? (event) => event.preventDefault() : undefined}
      >
        {content}
      </Link>
    );
  }

  const { variant: _v, size: _s, icon: _i, iconRight: _ir, loading: _l, className: _c, children: _ch, disabled, ...buttonProps } =
    props as ButtonElementProps;
  return (
    <button className={classes} disabled={disabled || loading} {...buttonProps}>
      {content}
    </button>
  );
}
