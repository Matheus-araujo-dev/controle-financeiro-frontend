import { formatCurrencyBRL } from '../../shared/currency';
import type { FaturaItem } from '../../types/financeiro';
import { formatShortDay } from '../../components/data/mobile-day-groups';
import { CardMenu, STATUS_DOT } from './FinancialAccountMobileCard';
import type { ReactNode } from 'react';

/** Tipo do item em uma palavra (chip da linha 3). */
export function tipoFaturaItem(item: Pick<FaturaItem, 'ehEstorno' | 'statusCodigo' | 'quantidadeParcelas'>) {
  if (item.ehEstorno) return 'Estorno';
  if (item.statusCodigo === 'CANCELADA') return 'Cancelada';
  return (item.quantidadeParcelas ?? 1) > 1 ? 'Parcelada' : 'Avulsa';
}

/**
 * Card compacto do item da fatura no celular: data pequena, título em 1 linha + valor, recebedor,
 * chips (pagador · parcela · tipo) com status discreto e menu ⋯. O título não repete a parcela
 * quando ela já aparece no chip.
 */
export function FaturaItemMobileCard({
  item,
  showDate = false,
  onToggleSelect,
  selected = false,
  selectionMode = false,
  statusLabel,
  onAbrir,
  onAbrirReembolso
}: {
  item: FaturaItem;
  /** @deprecated seleção por toque longo; ignorado. */
  checkbox?: ReactNode;
  showDate?: boolean;
  onToggleSelect?: () => void;
  selected?: boolean;
  selectionMode?: boolean;
  statusLabel: string;
  onAbrir: () => void;
  /** Abre o reembolso (conta a receber) gerado pelo item. */
  onAbrirReembolso?: () => void;
}) {
  const data = showDate ? formatShortDay(item.dataCompra) : null;
  const parcela = (item.quantidadeParcelas ?? 1) > 1 ? `${item.numeroParcela}/${item.quantidadeParcelas}` : null;
  const descricao = item.descricao ?? '-';
  const titulo = parcela && descricao.endsWith(parcela) ? descricao.slice(0, -parcela.length).trimEnd() || descricao : descricao;
  const chips = [item.pagadorNome, parcela, tipoFaturaItem(item), item.ehRecorrente ? 'Recorrente' : null].filter((v): v is string => Boolean(v));
  const cancelada = item.statusCodigo === 'CANCELADA' && !item.ehEstorno;
  const temReembolso = Boolean(item.gerouReembolso) && !item.ehEstorno;
  const dot = item.ehEstorno ? 'bg-success' : STATUS_DOT[item.statusCodigo ?? ''] ?? 'bg-on-surface-variant';

  return (
    <div className="min-w-0">
      <div className="min-w-0">
        <div className={`flex min-w-0 items-baseline justify-between gap-2 ${selected ? 'pr-6' : ''}`}>
          <span
            className={`min-w-0 truncate text-sm font-bold ${item.ehEstorno ? 'text-primary' : cancelada ? 'text-on-surface-variant line-through' : 'text-on-surface'}`}
            title={item.descricao ?? undefined}
          >
            {titulo}
          </span>
          <span className={`shrink-0 whitespace-nowrap text-sm font-bold ${item.ehEstorno ? 'text-primary' : 'text-on-surface'}`}>
            {formatCurrencyBRL(Number(item.valorLiquido ?? 0))}
          </span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="min-w-0 truncate text-xs text-on-surface">{item.recebedorNome ?? '—'}</span>
          {temReembolso && onAbrirReembolso ? (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onAbrirReembolso(); }}
              onKeyDown={(e) => e.stopPropagation()}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"
              aria-label="Abrir reembolso"
            >
              Reembolso
              <span className="material-symbols-outlined text-[11px]" aria-hidden="true">open_in_new</span>
            </button>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
              {statusLabel}
            </span>
          )}
        </div>
        <div className="-mb-2 flex min-w-0 items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[11px] text-on-surface-variant" data-testid="fatura-item-chips">{data ? <span className="font-semibold text-on-surface">{data}{chips.length ? ' · ' : ''}</span> : null}{chips.join(' · ')}</span>
          {selectionMode ? null : <div className="-mr-2 -mt-2 shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <CardMenu items={[
              { key: 'abrir', label: 'Abrir lançamento', icon: 'open_in_new', onSelect: onAbrir },
              ...(temReembolso && onAbrirReembolso ? [{ key: 'reembolso', label: 'Abrir reembolso', icon: 'currency_exchange', onSelect: onAbrirReembolso }] : []),
              ...(onToggleSelect ? [{ key: 'selecionar', label: selected ? 'Desmarcar' : 'Selecionar', icon: selected ? 'close' : 'checklist', onSelect: onToggleSelect }] : [])
            ]} />
          </div>}
        </div>
      </div>
    </div>
  );
}
