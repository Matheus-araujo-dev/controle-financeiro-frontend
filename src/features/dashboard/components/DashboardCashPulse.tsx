import React, { useState } from 'react';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { formatCurrencyBRL } from '../../../shared/currency';
import type { DashboardFluxoCaixaDia } from '../../../types/dashboard';
import { todayIso } from '../../../shared/date';

interface DashboardCashPulseProps {
  items: DashboardFluxoCaixaDia[];
}

function parseLocalDate(iso: string) {
  return new Date(iso + 'T00:00:00');
}

function formatShortDate(iso: string) {
  return parseLocalDate(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export const DashboardCashPulse: React.FC<DashboardCashPulseProps> = ({ items }) => {
  const today = todayIso();
  const safeItems = items ?? [];
  const todayIndex = safeItems.findIndex(i => i.data === today);
  const defaultIndex = todayIndex >= 0 ? todayIndex : Math.max(safeItems.length - 1, 0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const displayIndex = activeIndex ?? defaultIndex;
  const displayItem = safeItems[displayIndex] ?? null;

  // UX-W-10: escala real com linha do zero — saldo negativo desce, e o dia de hoje tem a
  // altura do próprio saldo (antes era fixa em 95% e parecia sempre o maior do mês).
  const saldos = safeItems.map(i => i.saldoFinalPrevisto);
  const top = Math.max(0, ...saldos);
  const bottom = Math.min(0, ...saldos);
  const range = top - bottom || 1;
  const zeroPct = (top / range) * 100;
  const diasCriticos = safeItems.filter(i => i.riscoSaldoNegativo).length;

  function handleKeyDown(event: React.KeyboardEvent) {
    if (safeItems.length === 0) return;
    let next: number;
    if (event.key === 'ArrowRight') next = Math.min(displayIndex + 1, safeItems.length - 1);
    else if (event.key === 'ArrowLeft') next = Math.max(displayIndex - 1, 0);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = safeItems.length - 1;
    else return;
    event.preventDefault();
    setActiveIndex(next);
    const buttons = (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button');
    buttons[next]?.focus();
  }

  const labelIndices = new Set<number>();
  if (safeItems.length > 0) {
    labelIndices.add(0);
    for (let i = 7; i < safeItems.length; i += 7) labelIndices.add(i);
    if (safeItems.length > 1) labelIndices.add(safeItems.length - 1);
  }

  return (
    <div className="lg:col-span-2 p-6 flex flex-col gap-4 bg-surface-container-low rounded-2xl border border-on-surface/6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-lg font-headline font-bold">Cash Pulse</h3>
          <p className="text-xs text-on-surface-variant">Saldo projetado dia a dia</p>
        </div>
        <StatusBadge
          tone={safeItems.length === 0 ? 'neutral' : diasCriticos > 0 ? 'danger' : 'success'}
          label={safeItems.length === 0 ? 'Sem dados' : diasCriticos > 0 ? `${diasCriticos} ${diasCriticos === 1 ? 'dia crítico' : 'dias críticos'}` : 'Saudável'}
        />
      </div>

      {/* Info panel */}
      <div aria-live="polite" className="flex items-center justify-between rounded-xl bg-surface-container px-3 py-2 border border-on-surface/5 min-h-[38px]">
        {displayItem ? (
          <>
            <span className="text-xs text-on-surface-variant font-medium">
              {formatShortDate(displayItem.data)}
              {displayItem.data === today && (
                <span className="ml-1.5 text-[9px] font-black uppercase tracking-widest text-primary/70">hoje</span>
              )}
            </span>
            <span
              className={`text-sm font-headline font-bold ${
                displayItem.saldoFinalPrevisto < 0 ? 'text-error' : 'text-primary'
              }`}
            >
              {formatCurrencyBRL(displayItem.saldoFinalPrevisto)}
            </span>
          </>
        ) : (
          <span className="text-xs text-on-surface-variant/40 w-full text-center">—</span>
        )}
      </div>

      {/* Chart */}
      <div className="flex flex-col gap-1">
        {/* Bars: um botão por dia, com foco por setas (roving tabindex). */}
        <div
          role="group"
          aria-label="Saldo projetado por dia. Use as setas para navegar."
          className="relative h-40 flex gap-px sm:gap-[1.5px]"
          onKeyDown={handleKeyDown}
        >
          {/* Linha do zero */}
          <div
            aria-hidden="true"
            className="absolute left-0 right-0 h-px bg-on-surface/20 pointer-events-none"
            style={{ top: `${zeroPct}%` }}
          />

          {safeItems.map((item, index) => {
            const value = item.saldoFinalPrevisto;
            const heightPct = Math.max((Math.abs(value) / range) * 100, 1.5);
            const topPct = value >= 0 ? zeroPct - heightPct : zeroPct;
            const isToday = item.data === today;
            const isCritical = item.riscoSaldoNegativo || value < 0;
            const isActive = displayIndex === index;

            const barClass = isCritical
              ? (isActive ? 'bg-error/70' : 'bg-error/35 group-hover:bg-error/55')
              : isToday
                ? 'bg-primary/75'
                : (isActive ? 'bg-primary/55' : 'bg-primary/25 group-hover:bg-primary/42');

            return (
              <button
                type="button"
                key={item.data}
                tabIndex={isActive ? 0 : -1}
                aria-label={`${formatShortDate(item.data)}${isToday ? ' (hoje)' : ''}: ${formatCurrencyBRL(value)}${item.riscoSaldoNegativo ? ', risco de saldo negativo' : ''}`}
                aria-pressed={isActive}
                className="group relative flex-1 h-full cursor-pointer rounded-t focus-visible:outline-2 focus-visible:outline-primary"
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
                onFocus={() => setActiveIndex(index)}
                onClick={() => setActiveIndex(index)}
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 transition-colors duration-100 ${value >= 0 ? 'rounded-t' : 'rounded-b'} ${barClass}`}
                  style={{ top: `${topPct}%`, height: `${heightPct}%` }}
                >
                  {isToday && <span className={`absolute left-0 right-0 h-0.5 rounded-full bg-primary ${value >= 0 ? 'top-0' : 'bottom-0'}`} />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Day labels */}
        <div className="relative h-4">
          {[...labelIndices].map(index => {
            // Centro da barra (as barras dividem a largura igualmente), não a borda.
            const pct = Math.round(((index + 0.5) / safeItems.length) * 1000) / 10;
            const day = parseLocalDate(safeItems[index].data).getDate();
            return (
              <span
                key={index}
                data-day-label
                className="absolute text-[10px] tabular-nums text-on-surface-variant -translate-x-1/2 select-none"
                style={{ left: `${pct}%` }}
              >
                {day}
              </span>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      {safeItems.length > 0 && (
        <div className="flex justify-between pt-3 border-t border-outline-variant/10 text-[10px] text-on-surface-variant font-bold tracking-widest uppercase">
          <span>{formatShortDate(safeItems[0].data)}</span>
          <span>Projeção até {formatShortDate(safeItems[safeItems.length - 1].data)}</span>
        </div>
      )}
    </div>
  );
};
