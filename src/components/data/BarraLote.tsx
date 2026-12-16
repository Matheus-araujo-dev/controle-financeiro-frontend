import type { ReactNode } from 'react';
import { Button } from '../ui/Button';

export type AcaoBarraLote = {
  key: string;
  label: string;
  icon: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
};

type BarraLoteProps = {
  quantidade: number;
  rotulo: string;
  acoes: AcaoBarraLote[];
  onLimpar: () => void;
  /** Linha de resumo (padrão: "N selecionados"). */
  resumo?: ReactNode;
  /** Linha de apoio abaixo do resumo. */
  detalhe?: ReactNode;
  /** Ação principal: no celular ocupa a largura toda; no desktop fica por último. */
  principal?: AcaoBarraLote;
  testId?: string;
  ariaLabel?: string;
};

/**
 * Barra fixa com a contagem da seleção e as ações em lote.
 * Celular: resumo em cima, ação principal de largura total e as demais numa grade de 2 colunas com
 * rótulo inteiro (sem truncar em 360 px). "Limpar" some no celular (o X da barra de seleção limpa).
 * Fica acima da navegação inferior e do botão "+" e respeita a área segura.
 */
export function BarraLote({ quantidade, rotulo, acoes, onLimpar, resumo, detalhe, principal, testId = 'barra-lote', ariaLabel }: BarraLoteProps) {
  if (quantidade === 0) return null;
  const botao = (acao: AcaoBarraLote, extra = '') => (
    <Button
      key={acao.key}
      size="sm"
      variant={acao.variant ?? 'secondary'}
      disabled={acao.disabled}
      className={`max-lg:h-auto max-lg:min-h-11 max-lg:whitespace-normal max-lg:py-2 max-lg:text-left max-lg:leading-tight max-lg:[&>span]:overflow-visible max-lg:[&>span]:whitespace-normal ${extra}`}
      icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">{acao.icon}</span>}
      onClick={acao.onClick}
    >
      {acao.label}
    </Button>
  );
  return (
    <div
      role="region"
      aria-label={ariaLabel ?? `Ações em lote: ${rotulo}`}
      data-testid={testId}
      className="sticky bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-30 grid gap-2 rounded-2xl border border-primary/30 bg-surface-container/95 px-3 py-3 shadow-[0_-8px_30px_rgba(0,0,0,0.25)] backdrop-blur-md lg:bottom-3 lg:flex lg:flex-wrap lg:items-center lg:gap-x-4 lg:px-4"
    >
      <div className="min-w-0 lg:flex-1">
        <p className="text-sm font-bold text-on-surface" aria-live="polite">
          {resumo ?? `${quantidade} ${quantidade === 1 ? 'selecionado' : 'selecionados'}`}
        </p>
        {detalhe ? <div className="text-xs text-on-surface-variant">{detalhe}</div> : null}
      </div>
      {principal ? <div className="lg:order-last">{botao({ variant: 'primary', ...principal }, 'w-full max-lg:justify-center max-lg:!text-center')}</div> : null}
      <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap lg:items-center" data-testid="barra-lote-secundarias">
        <Button variant="ghost" size="sm" className="max-lg:hidden" onClick={onLimpar}>Limpar</Button>
        {acoes.map((acao) => botao(acao, acoes.length === 1 && !principal ? 'max-lg:col-span-2 max-lg:justify-center' : ''))}
      </div>
    </div>
  );
}
