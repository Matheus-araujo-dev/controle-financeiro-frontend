import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageState } from '../../components/states/PageState';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR, todayIso } from '../../shared/date';
import { getSessionRevision } from '../../store/auth-store';
import { loadPendingItems } from './pending-data';
import type { PendingItem } from './pending-items';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { groupByDay } from '../../components/data/mobile-day-groups';

const ROTULO_TIPO = { pagar: 'A pagar', receber: 'A receber', importacao: 'Revisão' } as const;
const DOT_MOTIVO: Record<string, string> = { Vencida: 'bg-error', 'Vence hoje': 'bg-warning' };

/** Pendências no celular: cards no padrão (título + valor; tipo/pessoa + motivo; ação) agrupados por dia. */
function PendenciasMobile({ rows, today }: { rows: PendingItem[]; today: string }) {
  const financeiras = rows.filter((row) => row.vencimento);
  const revisoes = rows.filter((row) => !row.vencimento);
  const grupos = [
    ...groupByDay(financeiras, (row) => row.vencimento).map((g) => ({ ...g, vencido: g.key < today })),
    ...(revisoes.length ? [{ key: 'revisao', label: 'IMPORTAÇÕES PARA REVISAR', items: revisoes, vencido: false }] : [])
  ];
  return (
    <div className="-mx-1">
      {grupos.map((grupo) => {
        const total = grupo.items.reduce((soma, row) => soma + (row.valor ?? 0), 0);
        return (
          <section key={grupo.key} aria-label={grupo.label} data-testid="pendencias-grupo">
            <h3 className={`sticky top-(--shell-header-h) z-10 m-0 flex items-center gap-1.5 bg-surface/95 px-2 pb-1 pt-3 text-[11px] font-black tracking-widest backdrop-blur ${grupo.vencido ? 'text-error' : 'text-on-surface-variant'}`}>
              {grupo.vencido ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-error" /> : null}
              {grupo.label}
              {total > 0 ? <span className="ml-auto tracking-normal">{formatCurrencyBRL(total)}</span> : null}
            </h3>
            <ul className="m-0 grid list-none gap-2 p-0 px-1">
              {grupo.items.map((row) => {
                const vencida = row.motivo === 'Vencida';
                return (
                  <li key={row.id}>
                    <Link to={row.href} className="block rounded-2xl border border-on-surface/5 bg-surface-container px-3 py-2.5 no-underline hover:bg-surface-container-high">
                      <span className="flex min-w-0 items-baseline justify-between gap-2">
                        <strong className="min-w-0 truncate text-sm font-bold text-on-surface">{row.descricao}</strong>
                        {row.valor !== null ? (
                          <span className={`shrink-0 whitespace-nowrap text-sm font-bold ${vencida ? 'text-error' : row.tipo === 'receber' ? 'text-primary' : 'text-on-surface'}`}>{formatCurrencyBRL(row.valor)}</span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-xs text-on-surface">{[ROTULO_TIPO[row.tipo], row.pessoaNome].filter(Boolean).join(' · ')}</span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
                          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT_MOTIVO[row.motivo] ?? 'bg-primary'}`} />
                          <span className={vencida ? 'text-error' : undefined}>{row.motivo}</span>
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-primary">{row.tipo === 'importacao' ? 'Revisar origem' : 'Abrir lançamento'} ›</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function localToday() {
  return todayIso();
}

export function PendingCenterPage() {
  const enabled = import.meta.env.VITE_PRODUCT_PENDING_ENABLED !== 'false';
  const [today, setToday] = useState(localToday);
  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const [params, setParams] = useSearchParams();
  const selected = params.get('tipo') ?? '';
  const tipo = ['pagar', 'receber', 'importacao'].includes(selected) ? selected : '';
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localToday()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const query = useQuery({
    queryKey: ['product-pendencias', getSessionRevision(), today],
    queryFn: () => loadPendingItems(today),
    enabled,
    staleTime: 0
  });
  if (!enabled) return <Navigate to="/dashboard" replace />;
  if (query.isPending) return <PageState state="loading" title="Carregando pendências" />;
  if (query.isError)
    return (
      <PageState
        state="error"
        title="Não foi possível carregar as pendências"
        subtitle="A lista não foi apresentada parcialmente. Atualize para consultar todas as origens."
        actionLabel="Tentar novamente"
        onAction={() => void query.refetch()}
      />
    );
  const rows = query.data.filter((row) => !tipo || row.tipo === tipo);
  return (
    <section className="space-y-6">
      <header>
        <p className="text-on-surface-variant max-lg:text-sm">
          Contas vencidas, vencimentos de hoje e dos próximos seis dias, e importações para revisar. Valores mostram o saldo restante;
          revisões não são novas dívidas.
        </p>
      </header>
      <div className="flex flex-wrap items-end gap-4 max-lg:flex-nowrap max-lg:gap-2">
        <label className="space-y-2 max-lg:min-w-0 max-lg:flex-1 max-lg:text-xs max-lg:font-semibold max-lg:text-on-surface-variant">
          Tipo de pendência
          <select
            aria-label="Tipo de pendência"
            className="block rounded-lg bg-surface-container p-3 max-lg:h-11 max-lg:w-full max-lg:py-0 max-lg:text-sm max-lg:text-on-surface"
            value={tipo}
            onChange={(event) => {
              const next = new URLSearchParams(params);
              if (event.target.value) next.set('tipo', event.target.value);
              else next.delete('tipo');
              setParams(next);
            }}
          >
            <option value="">Todas</option>
            <option value="pagar">A pagar</option>
            <option value="receber">A receber</option>
            <option value="importacao">Revisar importações</option>
          </select>
        </label>
        <button type="button" className="rounded-lg border px-4 py-3 max-lg:h-11 max-lg:py-0 max-lg:text-sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          Atualizar
        </button>
        <Link className="underline max-lg:flex max-lg:h-11 max-lg:items-center max-lg:whitespace-nowrap max-lg:text-sm" to="/agenda">
          <span className="max-lg:hidden">Abrir agenda completa</span><span className="lg:hidden">Agenda</span>
        </Link>
      </div>
      <p role="status">
        {rows.length} pendências neste recorte{query.isFetching ? ' · Atualizando' : ''}
      </p>
      {rows.length === 0 ? (
        <PageState
          state="empty"
          title="Nenhuma pendência neste recorte"
          subtitle="Consulte a agenda para outros períodos ou altere o filtro acima."
        />
      ) : compacto ? (
        <PendenciasMobile rows={rows} today={today} />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                to={row.href}
                className="flex flex-wrap justify-between gap-3 rounded-xl border border-outline-variant/20 bg-surface-container-low p-4"
              >
                <span>
                  <strong className="block">{row.descricao}</strong>
                  <span className="block text-sm text-on-surface-variant">
                    {row.tipo === 'pagar' ? 'A pagar' : row.tipo === 'receber' ? 'A receber' : 'Revisão'} · {row.motivo}
                    {row.pessoaNome ? ` · ${row.pessoaNome}` : ''}
                  </span>
                </span>
                <span className="text-right">
                  {row.valor !== null && <strong className="block">{formatCurrencyBRL(row.valor)}</strong>}
                  {row.vencimento && <span className="block text-sm">{formatDateBR(row.vencimento)}</span>}
                  <span className="block text-sm underline">{row.tipo === 'importacao' ? 'Revisar origem' : 'Abrir lançamento'}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
