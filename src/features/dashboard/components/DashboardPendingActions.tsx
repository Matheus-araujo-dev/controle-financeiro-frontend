import React from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR, addDaysIso, todayIso } from '../../../shared/date';
import { ehPendenciaAPagar, rotaPendencia, type DashboardContaResumo } from '../../../types/dashboard';

interface DashboardPendingActionsProps {
  /** Amostras (o backend manda até 5 vencidas e 10 a vencer); os totais vêm em `totais`. */
  vencidas: DashboardContaResumo[];
  aVencer: DashboardContaResumo[];
  /**
   * Totais do resumo — os mesmos dos cards "A pagar"/"A receber". Não são somados das listas, que são
   * truncadas: assim card e pendências nunca divergem.
   */
  totais: {
    totalAPagar: number;
    totalAReceber: number;
    totalAPagarVencido: number;
    totalAReceberVencido: number;
    quantidadeVencidas: number;
  };
}

type PendingGroup = 'vencidas' | 'hoje' | 'semana' | 'mes';

function groupByUrgency(vencidas: DashboardContaResumo[], aVencer: DashboardContaResumo[]) {
  const today = todayIso();
  const in7 = addDaysIso(today, 7);

  const groups: Record<PendingGroup, DashboardContaResumo[]> = {
    vencidas: vencidas,
    hoje: aVencer.filter(i => i.dataVencimento === today),
    semana: aVencer.filter(i => i.dataVencimento > today && i.dataVencimento <= in7),
    mes: aVencer.filter(i => i.dataVencimento > in7),
  };
  return groups;
}

const groupConfig: Record<PendingGroup, { label: string; icon: string; tone: 'danger' | 'warning' | 'neutral' | 'success' }> = {
  vencidas: { label: 'Vencidas', icon: 'error', tone: 'danger' },
  hoje: { label: 'Vencem hoje', icon: 'schedule', tone: 'warning' },
  semana: { label: 'Próximos 7 dias', icon: 'event_upcoming', tone: 'neutral' },
  mes: { label: 'Restante do mês', icon: 'calendar_month', tone: 'neutral' },
};

export const DashboardPendingActions: React.FC<DashboardPendingActionsProps> = ({
  vencidas,
  aVencer,
  totais
}) => {
  const navigate = useNavigate();
  const groups = groupByUrgency(vencidas, aVencer);
  // Pagar e receber nunca são somados entre si: um total misturado não tem significado (BUG-44).
  const { totalAPagar, totalAReceber, totalAPagarVencido: atrasoAPagar, totalAReceberVencido: atrasoAReceber, quantidadeVencidas } = totais;

  function handleClick(item: DashboardContaResumo) {
    navigate(rotaPendencia(item));
  }

  return (
    <div className="bg-surface-container-low rounded-2xl border border-on-surface/6 overflow-hidden">
      <div className="p-5 border-b border-on-surface/5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-headline font-bold flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">checklist</span>
            Pendências
          </h3>
          {quantidadeVencidas > 0 && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-error/15 text-error text-xs font-bold">
              <span className="material-symbols-outlined text-xs">warning</span>
              {quantidadeVencidas} vencida{quantidadeVencidas !== 1 ? 's' : ''}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <div>
            <span className="text-on-surface-variant">Total a pagar</span>
            <p className="text-sm font-bold text-on-surface">{formatCurrencyBRL(totalAPagar)}</p>
          </div>
          <div>
            <span className="text-on-surface-variant">Total a receber</span>
            <p className="text-sm font-bold text-on-surface">{formatCurrencyBRL(totalAReceber)}</p>
          </div>
          {atrasoAPagar > 0 && (
            <div>
              <span className="text-on-surface-variant">Em atraso a pagar</span>
              <p className="text-sm font-bold text-error">{formatCurrencyBRL(atrasoAPagar)}</p>
            </div>
          )}
          {atrasoAReceber > 0 && (
            <div>
              <span className="text-on-surface-variant">Em atraso a receber</span>
              <p className="text-sm font-bold text-warning">{formatCurrencyBRL(atrasoAReceber)}</p>
            </div>
          )}
        </div>
      </div>

      <div className="max-h-80 md:max-h-[420px] overflow-y-auto">
        {(Object.keys(groupConfig) as PendingGroup[]).map((key) => {
          const items = groups[key];
          if (!items.length) return null;
          const config = groupConfig[key];

          return (
            <div key={key} className="border-b border-on-surface/5 last:border-b-0">
              <div className="flex items-center gap-2 px-5 py-2 bg-surface-container/50">
                <span className={`material-symbols-outlined text-sm ${key === 'vencidas' ? 'text-error' : 'text-on-surface-variant'}`}>
                  {config.icon}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  {config.label}
                </span>
                <span className="text-[10px] font-bold text-on-surface-variant/50">
                  ({items.length})
                </span>
              </div>
              <ul>
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 px-5 py-2.5 hover:bg-on-surface/3 transition-colors cursor-pointer group"
                    onClick={() => handleClick(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleClick(item); }}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-on-surface truncate">{item.descricao}</span>
                        <StatusBadge
                          label={key === 'vencidas' ? 'Vencida' : item.tipoLancamento === 'FaturaCartao' ? 'Fatura' : ehPendenciaAPagar(item) ? 'A pagar' : 'A receber'}
                          tone={key === 'vencidas' ? 'danger' : ehPendenciaAPagar(item) ? 'warning' : 'success'}
                        />
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-[11px] text-on-surface-variant">
                          {formatDateBR(item.dataVencimento)}
                        </span>
                        {item.pessoaNome && (
                          <span className="text-[11px] text-on-surface-variant truncate">
                            {item.pessoaNome}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${ehPendenciaAPagar(item) ? 'text-error' : 'text-primary'}`}>
                        {formatCurrencyBRL(item.valor)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        {vencidas.length === 0 && aVencer.length === 0 && (
          <div className="flex flex-col items-center justify-center py-10 px-5">
            <span className="material-symbols-outlined text-3xl text-primary/30 mb-2">task_alt</span>
            <p className="text-sm text-on-surface-variant">Tudo em dia! Sem pendências.</p>
          </div>
        )}
      </div>
    </div>
  );
};
