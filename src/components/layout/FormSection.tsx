import { useState, type ReactNode } from 'react';

type FormSectionProps = {
  title?: string;
  eyebrow?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  sticky?: boolean;
  compact?: boolean;
  /**
   * Seção recolhível (UX-W-19): usa `<details>/<summary>`, acessível por teclado.
   * `defaultOpen` vale na montagem; `forceOpen` reabre (ex.: erro de validação dentro).
   */
  collapsible?: boolean;
  defaultOpen?: boolean;
  forceOpen?: boolean;
};

const sectionClass = 'bg-surface-container-low rounded-3xl p-5 sm:p-8 border border-outline-variant/10 shadow-lg';

function SectionHeader({ title, eyebrow, icon }: Pick<FormSectionProps, 'title' | 'eyebrow' | 'icon'>) {
  return (
    <>
      {icon && (
        <div className="w-12 h-12 bg-surface-container rounded-xl flex items-center justify-center shadow border border-on-surface/5 shrink-0 text-primary">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        {eyebrow && <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{eyebrow}</p>}
        {title && <h3 className="font-headline font-bold text-on-surface uppercase tracking-tight">{title}</h3>}
      </div>
    </>
  );
}

export function FormSection({
  title,
  eyebrow,
  icon,
  children,
  className = '',
  sticky = false,
  compact = false,
  collapsible = false,
  defaultOpen = true,
  forceOpen = false
}: FormSectionProps) {
  const [open, setOpen] = useState(defaultOpen || forceOpen);
  if (forceOpen && !open) setOpen(true);
  const stickyClass = sticky ? 'sticky top-[calc(var(--shell-header-h)+1.5rem)]' : '';

  if (collapsible) {
    return (
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className={`group ${sectionClass} ${stickyClass} ${className}`}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          <SectionHeader title={title} eyebrow={eyebrow} icon={icon} />
          <span aria-hidden="true" className="material-symbols-outlined ml-auto text-on-surface-variant transition-transform group-open:rotate-180">
            expand_more
          </span>
        </summary>
        <div className="mt-6">{children}</div>
      </details>
    );
  }

  return (
    <section className={`${sectionClass} ${stickyClass} ${className}`}>
      {(title || eyebrow || icon) && (
        <div className={`mb-6 flex items-center gap-3 ${compact ? 'mb-5' : ''}`}>
          <SectionHeader title={title} eyebrow={eyebrow} icon={icon} />
        </div>
      )}
      {children}
    </section>
  );
}
