import { Button } from '../ui/Button';

export type AcaoBarraLote = {
  key: string;
  label: string;
  icon: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
};

/** Barra fixa com a contagem da seleção e as ações em lote. */
export function BarraLote({ quantidade, rotulo, acoes, onLimpar }: { quantidade: number; rotulo: string; acoes: AcaoBarraLote[]; onLimpar: () => void }) {
  if (quantidade === 0) return null;
  return (
    <div
      role="region"
      aria-label={`Ações em lote: ${rotulo}`}
      data-testid="barra-lote"
      className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-30 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-primary/30 bg-surface-container/95 px-4 py-3 shadow-[0_-8px_30px_rgba(0,0,0,0.25)] backdrop-blur-md lg:bottom-3"
    >
      <p className="min-w-0 flex-1 text-sm font-bold text-on-surface" aria-live="polite">
        {quantidade} {quantidade === 1 ? 'selecionado' : 'selecionados'}
      </p>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        <Button variant="ghost" size="sm" className="max-sm:h-11" onClick={onLimpar}>Limpar</Button>
        {acoes.map((acao) => (
          <Button
            key={acao.key}
            size="sm"
            variant={acao.variant ?? 'secondary'}
            disabled={acao.disabled}
            className="max-sm:h-11"
            icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">{acao.icon}</span>}
            onClick={acao.onClick}
          >
            {acao.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
