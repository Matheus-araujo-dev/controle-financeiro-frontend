import React from 'react';
import { formatCurrencyBRL } from '../../../shared/currency';
import { pluralize } from '../../../shared/format';

interface KpiCardProps {
  label: string;
  /** `null` quando o dado não está disponível (falha de carga): mostra "—", nunca R$ 0,00 (UX-W-05). */
  value: number | null;
  icon: string;
  color: 'primary' | 'error' | 'secondary' | 'neutral';
  supportText?: string;
}

function valueColor(color: KpiCardProps['color'], value: number | null) {
  if (value === null) return 'text-on-surface-variant';
  if (color === 'primary') return value < 0 ? 'text-error' : 'text-primary';
  return 'text-on-surface';
}

const KpiCard: React.FC<KpiCardProps> = ({ 
  label, 
  value, 
  icon, 
  color, 
  supportText
}) => {
  const iconColors = {
    primary: 'text-primary',
    error: 'text-error',
    secondary: 'text-secondary',
    neutral: 'text-on-surface-variant'
  };

  return (
    <div className="rounded-card border border-on-surface/5 bg-surface-container-low transition-colors hover:border-on-surface/10 p-3 sm:p-6 sm:min-h-[148px] flex flex-col group">
      <div className="flex justify-between items-start gap-2">
        <span className="text-[11px] sm:text-xs uppercase tracking-wide text-on-surface-variant font-bold">
          {label}
        </span>
        <span
          className={`material-symbols-outlined ${iconColors[color]} group-hover:scale-110 transition-transform`}
          style={{ fontVariationSettings: "'FILL' 1" }}
        >
          {icon}
        </span>
      </div>
      <div className="mt-1.5 sm:mt-4">
        <p className={`text-lg sm:text-2xl lg:text-3xl font-headline font-bold leading-tight break-words ${valueColor(color, value)}`}>
          {value === null ? '—' : formatCurrencyBRL(value)}
        </p>

        {supportText && (
          <p className="text-xs sm:text-[13px] text-on-surface-variant mt-1 font-medium">
            {supportText}
          </p>
        )}
      </div>
    </div>
  );
};

interface DashboardKpiGridProps {
  saldoAtual: number | null;
  totalAPagar: number | null;
  totalAReceber: number | null;
  saldoProjetado: number | null;
  /** Quantas obrigações compõem o "A pagar" (contas em aberto e faturas sem conta), vinda do backend. */
  numContasPendentes: number;
  /** Mostrando dados do mês anterior enquanto o novo carrega (UX-W-06). */
  updating?: boolean;
}

export const DashboardKpiGrid: React.FC<DashboardKpiGridProps> = ({
  saldoAtual,
  totalAPagar,
  totalAReceber,
  saldoProjetado,
  numContasPendentes,
  updating = false
}) => {
  return (
    <div
      aria-busy={updating || undefined}
      className={`grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-6 transition-opacity ${updating ? 'opacity-60' : ''}`}
    >
      <KpiCard
        label="Saldo Atual"
        value={saldoAtual}
        icon="account_balance_wallet"
        color="primary"
      />
      <KpiCard
        label="A Pagar"
        value={totalAPagar}
        icon="payments"
        color="error"
        supportText={totalAPagar === null ? undefined : numContasPendentes === 0 ? 'Nada em aberto' : pluralize(numContasPendentes, 'conta em aberto', 'contas em aberto')}
      />
      <KpiCard
        label="A Receber"
        value={totalAReceber}
        icon="call_received"
        color="secondary"
      />
      <KpiCard
        label="Projetado"
        value={saldoProjetado}
        icon="insights"
        color="neutral"
        supportText="no fim do mês"
      />
    </div>
  );
};
