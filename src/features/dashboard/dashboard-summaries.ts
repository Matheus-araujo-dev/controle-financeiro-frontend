import { pluralize } from '../../shared/format';

/** Resumo exibido no cabeçalho recolhido do Cash Pulse (mobile). */
export function cashPulseSummary(totalDias: number, diasCriticos: number): string | undefined {
  if (totalDias === 0) return undefined;
  return diasCriticos > 0 ? pluralize(diasCriticos, 'dia crítico', 'dias críticos') : 'Saudável';
}

/** Resumo dos alertas de cobrança; `undefined` enquanto a análise não vale para o mês. */
export function anomaliesSummary(total: number | undefined): string | undefined {
  if (total === undefined) return undefined;
  return total === 0 ? 'Nenhum sinal' : pluralize(total, 'sinal', 'sinais');
}
