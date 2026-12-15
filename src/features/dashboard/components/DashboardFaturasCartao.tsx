import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import type { FaturaResumo } from '../../../types/financeiro';
import { useFaturasDoMes } from '../hooks/useFaturasDoMes';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR, formatMonthYearBR } from '../../../shared/date';
import { pluralize } from '../../../shared/format';
import { useInCollapsibleSection } from './DashboardCollapsibleSection';
import { InlineError } from '../../../components/states/InlineError';

interface DashboardFaturasCartaoProps {
  competencia: string;
}

export function DashboardFaturasCartao({ competencia }: DashboardFaturasCartaoProps) {
  const { data, isPending, isError, refetch } = useFaturasDoMes(competencia);
  const faturas = useMemo(
    () =>
      (data?.items ?? [])
        .filter((fatura) => fatura.statusCodigo === 'ABERTA')
        .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento)),
    [data]
  );

  const visiveis = faturas.slice(0, 4);
  const inCollapsible = useInCollapsibleSection();

  return (
    <div className="bg-surface-container-low p-4 sm:p-6 rounded-3xl border border-on-surface/5 space-y-4">
      <div className={`flex items-center justify-between ${inCollapsible ? 'max-md:justify-end' : ''}`}>
        <div className={`flex items-center gap-2 ${inCollapsible ? 'max-md:sr-only' : ''}`}>
          <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>credit_card</span>
          <h3 className="text-lg font-headline font-bold text-on-surface m-0">Faturas em aberto</h3>
        </div>
        <Link to="/faturas" className="tap-44 text-xs font-bold hover:underline uppercase tracking-wider" style={{ color: 'var(--color-primary)' }}>
          Ver todas
        </Link>
      </div>

      {isError ? (
        <InlineError message="Não foi possível carregar as faturas." onRetry={() => void refetch()} />
      ) : isPending ? (
        <p className="text-sm text-on-surface-variant animate-pulse">Carregando faturas...</p>
      ) : visiveis.length === 0 ? (
        <p className="text-sm text-on-surface-variant">Nenhuma fatura em aberto.</p>
      ) : (
        <div className="space-y-3">
          {visiveis.map((fatura: FaturaResumo) => (
            <Link
              key={fatura.id}
              to={`/faturas/${fatura.id}`}
              className="flex items-center justify-between gap-3 rounded-2xl bg-surface-container px-4 py-3 border border-on-surface/5 hover:border-primary/25 transition-all"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold text-on-surface truncate">{fatura.cartaoNome}</div>
                <div className="text-[11px] text-on-surface-variant">
                  {formatMonthYearBR(`${fatura.competencia}-01`)} · vence {formatDateBR(fatura.dataVencimento)} ·{' '}
                  {pluralize(fatura.quantidadeItens, 'item', 'itens')}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-base font-headline font-extrabold tabular-nums text-on-surface">
                  {formatCurrencyBRL(fatura.valorTotal)}
                </div>
              </div>
            </Link>
          ))}
          {faturas.length > visiveis.length ? (
            <p className="text-[11px] text-on-surface-variant text-center m-0">
              +{pluralize(faturas.length - visiveis.length, 'fatura', 'faturas')} na competência selecionada
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
