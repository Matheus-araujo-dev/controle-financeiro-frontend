import { Link } from 'react-router-dom';
import { formatCurrencyBRL } from '../../../shared/currency';
import type { DashboardContaGerencialResumoItem } from '../../../types/dashboard';
import type { OrcamentoCompetencia } from '../../../types/orcamento';
import { useInCollapsibleSection } from './DashboardCollapsibleSection';

interface Props {
  contasGerenciais: DashboardContaGerencialResumoItem[];
  orcamento: OrcamentoCompetencia | undefined;
}

function getBarColor(pct: number) {
  if (pct > 100) return 'bg-error';
  if (pct >= 80) return 'bg-warning';
  return 'bg-primary';
}

function getTextColor(pct: number) {
  if (pct > 100) return 'text-error';
  if (pct >= 80) return 'text-warning';
  return 'text-primary';
}

export function DashboardRealizadoVsPlanejado({ contasGerenciais, orcamento }: Props) {
  const despesas = contasGerenciais.filter((c) => c.tipo === 'Despesa');
  const metaMap = new Map(
    (orcamento?.itens ?? [])
      .filter((i) => i.valorMeta !== null)
      .map((i) => [i.contaGerencialId, i.valorMeta!])
  );

  const items = despesas
    .map((c) => {
      const meta = metaMap.get(c.contaGerencialId) ?? null;
      const pct = meta ? (c.valorTotal / meta) * 100 : null;
      return { ...c, meta, pct };
    })
    .sort((a, b) => b.valorTotal - a.valorTotal)
    .slice(0, 6);

  const temMeta = items.some((i) => i.meta !== null);
  // Sem orçamento, as barras mostram a participação de cada categoria: a maior ocupa a barra
  // inteira e o rótulo traz o % do total gasto no mês (antes ficavam todas cinza e cheias).
  const totalDespesas = despesas.reduce((soma, c) => soma + c.valorTotal, 0);
  const maiorValor = items.reduce((max, c) => Math.max(max, c.valorTotal), 0);
  const inCollapsible = useInCollapsibleSection();

  return (
    <div
      className={`flex flex-col gap-4 rounded-3xl border border-on-surface/5 bg-surface-container-low p-6 ${
        inCollapsible ? 'max-md:gap-3 max-md:px-4 max-md:py-4' : ''
      }`}
    >
      <div className={`flex items-center gap-3 ${inCollapsible ? 'max-md:hidden' : ''}`}>
        <div className="grid h-10 w-10 place-items-center rounded-xl border border-on-surface/5 bg-surface-container text-primary">
          <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>savings</span>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Realizado vs Planejado</p>
          <p className="font-headline text-base font-bold text-on-surface">Despesas por categoria</p>
          <p className="text-[11px] text-on-surface-variant">Pela data de vencimento, mesma base de Receitas vs Despesas</p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="py-4 text-center text-sm text-on-surface-variant">Sem despesas no período.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const participacao = totalDespesas > 0 ? (item.valorTotal / totalDespesas) * 100 : 0;
            const larguraRelativa = maiorValor > 0 ? (item.valorTotal / maiorValor) * 100 : 0;
            return (
              <li key={item.contaGerencialId}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs font-semibold text-on-surface">{item.descricao}</span>
                  <div className="shrink-0 text-right">
                    <span className="text-xs font-bold tabular-nums text-on-surface">{formatCurrencyBRL(item.valorTotal)}</span>
                    {item.meta !== null && (
                      <span className="ml-1 text-[10px] text-on-surface-variant">/ {formatCurrencyBRL(item.meta)}</span>
                    )}
                  </div>
                </div>
                {item.meta !== null && item.pct !== null ? (
                  <>
                    <div className="h-2 overflow-hidden rounded-full bg-on-surface/5">
                      <div
                        className={`h-full transition-all ${getBarColor(item.pct)}`}
                        style={{ width: `${Math.min(item.pct, 100)}%` }}
                      />
                    </div>
                    <div className="mt-0.5 flex justify-end">
                      <span className={`text-[10px] font-bold ${getTextColor(item.pct)}`}>
                        {item.pct.toFixed(0)}%
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2">
                    <div
                      className="h-2 flex-1 overflow-hidden rounded-full bg-on-surface/5"
                      role="meter"
                      aria-label={`${item.descricao}: ${participacao.toFixed(0)}% das despesas`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(participacao)}
                    >
                      <div className="h-full rounded-full bg-primary/70 transition-all" style={{ width: `${larguraRelativa}%` }} />
                    </div>
                    <span className="w-9 shrink-0 text-right text-[10px] font-bold tabular-nums text-on-surface-variant">
                      {participacao.toFixed(0)}%
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!temMeta && items.length > 0 && (
        <p className="m-0 text-[11px] text-on-surface-variant">
          % sobre o total de despesas. Configure metas em{' '}
          <Link to="/orcamento" className="font-semibold !text-primary hover:underline">Orçamento</Link> para ver o progresso.
        </p>
      )}
    </div>
  );
}
