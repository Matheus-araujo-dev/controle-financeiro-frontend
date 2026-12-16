import { formatCurrencyBRL } from '../../shared/currency';
import type { FaturaItem } from '../../types/financeiro';
import { CardMenu, diaMes, STATUS_DOT } from './FinancialAccountMobileCard';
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
  checkbox,
  statusLabel,
  onAbrir
}: {
  item: FaturaItem;
  checkbox?: ReactNode;
  statusLabel: string;
  onAbrir: () => void;
}) {
  const data = diaMes(item.dataCompra);
  const parcela = (item.quantidadeParcelas ?? 1) > 1 ? `${item.numeroParcela}/${item.quantidadeParcelas}` : null;
  const descricao = item.descricao ?? '-';
  const titulo = parcela && descricao.endsWith(parcela) ? descricao.slice(0, -parcela.length).trimEnd() || descricao : descricao;
  const chips = [item.pagadorNome, parcela, tipoFaturaItem(item)].filter((v): v is string => Boolean(v));
  const cancelada = item.statusCodigo === 'CANCELADA' && !item.ehEstorno;
  const dot = item.ehEstorno ? 'bg-success' : STATUS_DOT[item.statusCodigo ?? ''] ?? 'bg-on-surface-variant';

  return (
    <div className="flex min-w-0 items-start gap-2.5">
      {checkbox ? <div className="-my-1 -ml-2 shrink-0">{checkbox}</div> : null}
      <div className="flex w-10 shrink-0 flex-col items-center rounded-lg bg-surface-container-high py-1 leading-none text-on-surface">
        <span className="text-sm font-black">{data?.dia ?? '--'}</span>
        <span className="mt-0.5 text-[10px] font-bold text-on-surface-variant">{data?.mes ?? ''}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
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
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
            {statusLabel}
          </span>
        </div>
        <div className="-mb-2 flex min-w-0 items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[11px] text-on-surface-variant" data-testid="fatura-item-chips">{chips.join(' · ')}</span>
          <div className="-mr-2 -mt-2 shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <CardMenu items={[{ key: 'abrir', label: 'Abrir lançamento', icon: 'open_in_new', onSelect: onAbrir }]} />
          </div>
        </div>
      </div>
    </div>
  );
}
