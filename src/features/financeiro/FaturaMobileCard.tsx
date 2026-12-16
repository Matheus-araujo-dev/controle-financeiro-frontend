import { formatCurrencyBRL } from '../../shared/currency';
import type { FaturaResumo } from '../../types/financeiro';
import { conferenciaFatura } from './fatura-conferencia';

const DOT: Record<string, string> = {
  ABERTA: 'bg-primary',
  FECHADA: 'bg-warning',
  PAGA: 'bg-success',
  VENCIDA: 'bg-error',
  PARCIAL: 'bg-warning'
};

const ddmm = (iso?: string | null) => {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[2]}/${m[1]}` : '--';
};

/**
 * Card compacto da fatura no celular: cartão + final numa linha com o valor à direita; fechamento e
 * vencimento com o status; itens e o progresso da conferência (quando há documento importado).
 */
export function FaturaMobileCard({ fatura, numeroFinal }: { fatura: FaturaResumo; numeroFinal?: string | null }) {
  const conferencia = conferenciaFatura(fatura);
  const pct = conferencia && conferencia.documento > 0 ? Math.max(0, Math.min(100, (conferencia.conferido / conferencia.documento) * 100)) : null;
  const vencida = String(fatura.statusCodigo) === 'VENCIDA';
  const itens = fatura.quantidadeItens ?? 0;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-bold text-on-surface" title={fatura.cartaoNome ?? undefined}>
          {fatura.cartaoNome}
          {numeroFinal ? <span className="font-medium text-on-surface-variant"> •{numeroFinal}</span> : null}
        </span>
        <span className={`shrink-0 whitespace-nowrap text-sm font-bold ${fatura.statusCodigo === 'ABERTA' ? 'text-primary' : vencida ? 'text-error' : 'text-on-surface'}`}>
          {formatCurrencyBRL(Number(fatura.valorTotal ?? 0))}
        </span>
      </div>
      <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs text-on-surface">Fecha {ddmm(fatura.dataFechamento)} · Vence {ddmm(fatura.dataVencimento)}</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[fatura.statusCodigo] ?? 'bg-on-surface-variant'}`} />
          <span className={vencida ? 'text-error' : undefined}>{fatura.statusNome}</span>
        </span>
      </div>
      <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[11px] text-on-surface-variant" data-testid="fatura-card-linha3">
        <span className="shrink-0">{itens} {itens === 1 ? 'item' : 'itens'}</span>
        {conferencia ? (
          <>
            <span aria-hidden="true">·</span>
            <span className="min-w-0 truncate" data-testid="fatura-conferencia">
              {formatCurrencyBRL(conferencia.conferido)} de {formatCurrencyBRL(conferencia.documento)} conferido
            </span>
            {pct != null ? (
              <span aria-hidden="true" className="ml-auto h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-on-surface/10">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </span>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
