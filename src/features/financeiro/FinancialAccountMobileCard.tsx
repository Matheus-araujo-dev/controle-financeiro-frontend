import { useId, useRef, useState, type ReactNode } from 'react';
import { ActionMenuSurface } from '../../components/data/ActionMenuSurface';
import { copiarCodigo } from '../../components/pagamento/CopiarCodigoButton';
import { formatShortDay } from '../../components/data/mobile-day-groups';
import { formatCurrencyBRL } from '../../shared/currency';
import type { StatusContaCodigo } from '../../types/financeiro';
import { ParticipantesContaUnicaResumo } from './ParticipantesContaUnica';
import { resolveRowActions, type FinancialRecord } from './account-row-actions';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** @deprecated use formatShortDay/groupByDay. */
export function diaMes(iso?: string | null): { dia: string; mes: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return null;
  return { dia: m[3], mes: MESES[Number(m[2]) - 1] ?? '' };
}

export const STATUS_DOT: Partial<Record<StatusContaCodigo | string, string>> = {
  LIQUIDADA: 'bg-success',
  VENCIDA: 'bg-error',
  PARCIAL: 'bg-warning',
  PENDENTE: 'bg-warning',
  CANCELADA: 'bg-on-surface-variant',
  EM_FATURA: 'bg-primary',
  FUTURO: 'bg-on-surface-variant'
};

/** Rótulo do botão de copiar conforme o tipo do código efetivo. */
export function rotuloCopiar(tipo?: string | null) {
  return tipo === 'CHAVE_PIX' || tipo === 'PIX_COPIA_E_COLA' ? 'Copiar Pix' : 'Copiar código';
}

export type MobileCardMenuItem = { key: string; label: string; icon: string; onSelect: () => void; danger?: boolean };

export type FinancialAccountMobileCardProps = {
  record: FinancialRecord;
  isPagar: boolean;
  /** @deprecated no celular a seleção é por toque longo; ignorado. */
  checkbox?: ReactNode;
  /** Mostra a data pequena na linha 3 (lista não agrupada por dia). */
  showDate?: boolean;
  /** Item "Selecionar" do menu ⋯ (caminho de teclado/leitor de tela para a seleção em lote). */
  onToggleSelect?: () => void;
  selected?: boolean;
  /** Modo de seleção: some a faixa de ações (card compacto). */
  selectionMode?: boolean;
  statusLabel: string;
  erroLote?: string;
  onLiquidar: () => void;
  onVerFatura: () => void;
  onEstornar?: () => void;
  onDuplicar: () => void;
  onAbrir: () => void;
  onAbrirVinculada?: () => void;
};

/**
 * Card compacto de conta a pagar/receber no celular: data pequena, título em até 2 linhas,
 * pessoa + valor, chips (forma · membro · parcela) com status discreto, e uma faixa de ações
 * sempre igual — copiar código (quando há), ação principal (Pagar/Receber ou Ver fatura) e ⋯.
 */
export function FinancialAccountMobileCard({
  record,
  isPagar,
  showDate = false,
  onToggleSelect,
  selected = false,
  selectionMode = false,
  statusLabel,
  erroLote,
  onLiquidar,
  onVerFatura,
  onEstornar,
  onDuplicar,
  onAbrir,
  onAbrirVinculada
}: FinancialAccountMobileCardProps) {
  const { isLiquidated, isParcial, canEstornar, canLiquidate, paidByInvoice } = resolveRowActions(record, isPagar);
  const data = showDate ? formatShortDay(record.dataVencimento) : null;
  const vencida = record.statusCodigo === 'VENCIDA';
  const pessoa = isPagar ? record.recebedorNome : record.pagadorNome;
  const membro = isPagar ? record.pagadorNome : record.recebedorNome;
  const parcela = (record.quantidadeParcelas ?? 1) > 1 ? `${record.numeroParcela}/${record.quantidadeParcelas}` : null;
  const chips = [record.formaPagamentoNome, membro, parcela].filter((v): v is string => Boolean(v && v !== '—'));
  const codigo = isPagar && !isLiquidated ? record.pagamento?.codigoEfetivo : null;
  const restante = isParcial && record.valorPago != null ? (record.valorLiquido ?? 0) - record.valorPago : null;

  const menu: MobileCardMenuItem[] = [
    ...(record.statusCodigo !== 'EM_FATURA' ? [{ key: 'similar', label: 'Lançar similar', icon: 'add_circle', onSelect: onDuplicar }] : []),
    ...(canEstornar && onEstornar ? [{ key: 'estornar', label: 'Estornar', icon: 'undo', onSelect: onEstornar }] : []),
    ...(record.contaVinculadaId && onAbrirVinculada ? [{ key: 'reembolso', label: 'Ver reembolso', icon: 'link', onSelect: onAbrirVinculada }] : []),
    { key: 'abrir', label: 'Abrir / editar', icon: 'edit', onSelect: onAbrir },
    ...(onToggleSelect ? [{ key: 'selecionar', label: selected ? 'Desmarcar' : 'Selecionar', icon: selected ? 'close' : 'checklist', onSelect: onToggleSelect }] : [])
  ];

  const primaryLabel = isPagar ? 'Pagar' : 'Receber';

  return (
    <div className="min-w-0">
      <div className={`min-w-0 ${vencida ? '-ml-3 border-l-[3px] border-error pl-2.5' : ''}`}>
        <div className="min-w-0">
          <div className={`flex min-w-0 items-center gap-1.5 ${selected ? 'pr-6' : ''}`}>
            <span className="line-clamp-2 min-w-0 break-words text-sm font-bold leading-snug text-on-surface" title={record.descricao ?? undefined}>
              {record.descricao ?? '-'}
            </span>
            {record.ehContaDaFatura ? (
              <span className="shrink-0 rounded-full bg-on-surface/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant">Fatura</span>
            ) : null}
          </div>
          <div className="mt-0.5 flex min-w-0 items-baseline justify-between gap-2">
            <span className="min-w-0 truncate text-xs text-on-surface">{pessoa ?? '—'}</span>
            <span className={`shrink-0 whitespace-nowrap text-sm font-bold ${vencida ? 'text-error' : 'text-on-surface'}`}>
              {formatCurrencyBRL(record.valorLiquido ?? 0)}
            </span>
          </div>
          <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[11px] text-on-surface-variant" data-testid="card-chips">
              {data ? <span className={`font-semibold ${vencida ? 'text-error' : 'text-on-surface'}`}>{data}{chips.length ? ' · ' : ''}</span> : null}
              {chips.join(' · ')}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_DOT[record.statusCodigo ?? 'PENDENTE'] ?? 'bg-on-surface-variant'}`} />
              <span className={vencida ? 'text-error' : undefined}>{statusLabel}</span>
            </span>
          </div>
          {restante != null && restante > 0 ? (
            <div className="text-[11px] text-on-surface-variant">
              <span className="text-primary">{formatCurrencyBRL(record.valorPago ?? 0)} pago</span> · {formatCurrencyBRL(restante)} restante
            </div>
          ) : null}
          <ParticipantesContaUnicaResumo participantes={record.participantes} />
          {erroLote ? <div role="alert" className="text-xs font-semibold text-error">Não liquidada: {erroLote}</div> : null}
        </div>
      </div>

      {selectionMode ? null : <div
        className="mt-2 flex items-center justify-end gap-1.5 border-t border-on-surface/5 pt-1.5"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        {codigo ? (
          <button
            type="button"
            onClick={() => void copiarCodigo(codigo)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-primary/40 px-3 text-xs font-semibold text-primary hover:bg-primary/10"
          >
            <span aria-hidden="true" className="material-symbols-outlined !text-[18px] leading-none">content_copy</span>
            {rotuloCopiar(record.pagamento?.tipoEfetivo)}
          </button>
        ) : null}
        {paidByInvoice ? (
          <button
            type="button"
            onClick={onVerFatura}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-surface-container-high px-3 text-xs font-bold text-on-surface hover:bg-on-surface/10"
          >
            <span aria-hidden="true" className="material-symbols-outlined !text-[18px] leading-none">credit_card</span>
            Ver fatura
          </button>
        ) : canLiquidate ? (
          <button
            type="button"
            onClick={onLiquidar}
            aria-label={isParcial ? `${primaryLabel} restante` : primaryLabel}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-bold text-on-primary hover:opacity-90"
          >
            <span aria-hidden="true" className="material-symbols-outlined !text-[18px] leading-none" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
            {primaryLabel}
          </button>
        ) : null}
        <CardMenu items={menu} />
      </div>}
    </div>
  );
}

export function CardMenu({ items }: { items: MobileCardMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Mais ações"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-xl text-on-surface-variant hover:bg-on-surface/5 hover:text-on-surface"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-xl">more_horiz</span>
      </button>
      <ActionMenuSurface open={open} onClose={() => setOpen(false)} anchorRef={buttonRef} id={menuId} label="Mais ações">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
              item.onSelect();
            }}
            className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium hover:bg-on-surface/5 ${item.danger ? 'text-error' : 'text-on-surface'}`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-lg text-on-surface-variant">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </ActionMenuSurface>
    </div>
  );
}
