import { AppDataTable } from '../../../components/data/AppDataTable';
import { Link } from 'react-router-dom';
import type { DashboardFluxoCaixa } from '../../../types/dashboard';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import { analyzeCashFlow } from './cash-flow-health';

type Props = { data?: DashboardFluxoCaixa; referenceMonth: string; loading?: boolean; error?: boolean; onRetry?: () => void };
export function DashboardCashHealth({ data, referenceMonth, loading, error, onRetry }: Props) {
  const health = analyzeCashFlow(data, referenceMonth);
  const message = error ? 'Previsão indisponível' : loading ? 'Atualizando previsão' : health.state === 'empty' ? 'Sem dados de caixa' : health.state === 'incomplete' ? 'Previsão incompleta' : null;
  return <section aria-label="Saúde e previsão de caixa" className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 sm:p-6 space-y-3 sm:space-y-4">
    <h2 className="text-lg font-bold">Saúde e previsão de caixa</h2>
    {message ? <div role="status"><p>{message}</p><p className="text-sm text-on-surface-variant">Aguarde dados completos do mês para avaliar o risco.</p>{error && <button type="button" className="underline p-2" onClick={onRetry}>Tentar novamente</button>}</div> : health.state === 'ready' && <>
      <p className={health.firstNegative ? 'text-error font-bold' : 'text-on-surface'}>{health.firstNegative ? `Primeiro saldo negativo: ${formatDateBR(health.firstNegative)}` : 'Nenhum saldo negativo no período informado'}</p>
      <p className="text-sm text-on-surface-variant">De {formatDateBR(health.start)} a {formatDateBR(health.end)} · Todas as contas. Estimativa baseada nos registros disponíveis; não é garantia de saldo nem confirmação de conciliação.</p>
      <dl className="grid gap-2 sm:grid-cols-3 sm:gap-4 [&>div]:max-sm:flex [&>div]:max-sm:items-baseline [&>div]:max-sm:justify-between [&>div]:max-sm:gap-3 [&_dd]:max-sm:text-right">
        <div><dt>Menor saldo diário</dt><dd className="font-bold">{formatCurrencyBRL(health.minimum)}</dd></div>
        <div><dt>Saldo ao fim do período</dt><dd className="font-bold">{formatCurrencyBRL(health.final)}</dd></div>
        <div><dt>Tendência no período</dt><dd className="font-bold">{health.change > 0 ? 'Aumento' : health.change < 0 ? 'Redução' : 'Estável'}{health.change !== 0 && ` de ${formatCurrencyBRL(Math.abs(health.change))}`}</dd></div>
      </dl>
      <p className="text-sm">Saldo inicial de {formatCurrencyBRL(health.initial)}, mais entradas e menos saídas. A data negativa é a primeira da série do mês, podendo estar no passado. Projeções ainda não materializadas seguem as regras do mês selecionado.</p>
      <details><summary className="cursor-pointer underline py-3 sm:py-2">Ver composição diária</summary>
        <div className="max-h-80 overflow-auto"><AppDataTable
          ariaLabel="Composição diária do caixa"
          rowKey="data"
          dataSource={data!.itens}
          rowClassName={day => day.riscoSaldoNegativo ? 'text-error' : ''}
          columns={[
            { key: 'data', dataIndex: 'data', title: 'Data', align: 'right', sorter: false, render: (value, day) => <span className={day.riscoSaldoNegativo ? 'text-error' : ''}>{formatDateBR(String(value))}</span> },
            ...(['saldoInicial', 'entradasPrevistas', 'saidasPrevistas', 'saldoFinalPrevisto'] as const).map((key, index) => ({
              key, dataIndex: key, title: ['Saldo inicial', 'Entradas', 'Saídas', 'Saldo final'][index], layout: 'money' as const, align: 'right' as const, sorter: false,
              render: (value: number, day: DashboardFluxoCaixa['itens'][number]) => <span className={day.riscoSaldoNegativo ? 'text-error' : ''}>{formatCurrencyBRL(value)}</span>
            }))
          ]}
        /></div>
      </details>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm underline [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center sm:[&>a]:min-h-0">
        <Link to={`/contas-pagar?dataInicial=${health.start}&dataFinal=${health.end}`}>Consultar contas a pagar</Link>
        <Link to={`/contas-receber?dataInicial=${health.start}&dataFinal=${health.end}`}>Consultar contas a receber</Link>
        <Link to={`/movimentacoes?dataInicial=${health.start}&dataFinal=${health.end}`}>Consultar movimentações</Link>
      </div>
      <p className="text-xs text-on-surface-variant">As consultas abrem registros do período; previsões de recorrências ainda não geradas podem não aparecer como lançamentos.</p>
    </>}
  </section>;
}
