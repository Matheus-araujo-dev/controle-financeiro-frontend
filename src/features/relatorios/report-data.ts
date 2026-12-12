import type { ReportKey, ReportState } from './relatorios-config';

const sourceReports: Record<keyof ReportState, ReportKey[]> = {
  resumo: [],
  responsaveis: ['responsaveis', 'contas-gerenciais', 'dre', 'analises', 'inadimplencia', 'compras', 'recorrencias', 'lancamentos'],
  contasGerenciais: ['contas-gerenciais', 'dre', 'analises'],
  fluxoCaixa: ['fluxo-caixa', 'alertas'],
  previsoes: ['previsoes'],
  contasPagarVencidas: ['inadimplencia'],
  contasReceberVencidas: ['inadimplencia'],
  faturas: ['faturas', 'cartoes'],
  recorrencias: ['recorrencias', 'alertas'],
  compras: ['compras'],
  comparativo: ['comparativo', 'alertas'],
  cartoes: ['cartoes', 'faturas'],
  contasPagarLancamentos: ['lancamentos'],
  contasReceberLancamentos: ['lancamentos']
};

export function reportNeedsSource(report: ReportKey, source: keyof ReportState) {
  return source === 'resumo' || sourceReports[source].includes(report);
}

export { loadAllPages as loadAllReportPages } from '../../shared/load-all-pages';

/**
 * Filtro que a API só aceita com um valor: uma opção marcada filtra no servidor;
 * nenhuma ou várias não filtram (várias = todas, ou filtro feito no cliente).
 */
export function singleFilterValue<T extends string>(values: string[]): T | undefined {
  return values.length === 1 ? (values[0] as T) : undefined;
}

/** Lista para a API apenas quando há mais de uma opção marcada. */
export function multiFilterValues<T extends string>(values: string[]): T[] | undefined {
  return values.length > 1 ? (values as T[]) : undefined;
}

/** Seleção única em um seletor de múltipla escolha: vale a opção recém-marcada. */
export function pickSingleSelection(current: string, next: string[]): string {
  return next.find((value) => value !== current) ?? next[0] ?? '';
}
