import { createContext, useContext, useId, useState, type ReactNode } from 'react';

const InCollapsibleContext = createContext(false);

/**
 * `true` quando o cartão está dentro de uma seção recolhível. No celular o botão da seção já
 * mostra o título, então o cartão deve esconder o próprio cabeçalho e a moldura (`max-md:`),
 * evitando cartão dentro de cartão e título duplicado.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useInCollapsibleSection() {
  return useContext(InCollapsibleContext);
}

interface DashboardCollapsibleSectionProps {
  title: string;
  icon: string;
  /** Resumo curto exibido na linha recolhida (ex.: "3 dias críticos"). */
  summary?: ReactNode;
  /** Classes aplicadas ao contêiner — use variantes `max-md:` (ex.: ordem no celular). */
  className?: string;
  children: ReactNode;
}

/**
 * Seção secundária do dashboard.
 *
 * No celular (< md) vira uma linha recolhível, fechada por padrão, para o dashboard caber em
 * poucas telas. A partir de `md` o wrapper usa `display: contents`: o cartão filho continua
 * sendo item direto da grade e nada muda no layout de tablet/desktop.
 *
 * O conteúdo permanece montado quando recolhido (apenas oculto por CSS), então as consultas
 * de cada cartão não são refeitas ao expandir.
 */
export function DashboardCollapsibleSection({ title, icon, summary, className = '', children }: DashboardCollapsibleSectionProps) {
  const [open, setOpen] = useState(false);
  const regionId = useId();

  return (
    <div className={`md:contents ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-on-surface/6 bg-surface-container-low px-4 py-2 text-left transition-colors hover:bg-surface-container md:hidden"
      >
        <span className="material-symbols-outlined shrink-0 text-xl text-primary" aria-hidden="true">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-on-surface">{title}</span>
        {summary ? <span className="shrink-0 text-xs font-semibold text-on-surface-variant">{summary}</span> : null}
        <span
          className={`material-symbols-outlined shrink-0 text-xl text-on-surface-variant transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>
      <div id={regionId} className={open ? 'max-md:mt-2 md:contents' : 'max-md:hidden md:contents'}>
        <InCollapsibleContext.Provider value={true}>{children}</InCollapsibleContext.Provider>
      </div>
    </div>
  );
}
