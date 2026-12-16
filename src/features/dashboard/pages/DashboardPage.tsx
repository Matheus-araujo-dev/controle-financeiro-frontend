import { useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/Button';
import { MultiSelectFilter } from '../../../components/layout';
import { DashboardCollapsibleSection } from '../components/DashboardCollapsibleSection';
import { DashboardKpiGrid } from '../components/DashboardKpiGrid';
import { DashboardFaturasCartao } from '../components/DashboardFaturasCartao';
import { DashboardCashHealth } from '../components/DashboardCashHealth';
import { DashboardAnomalies } from '../components/DashboardAnomalies';
import { DashboardCashPulse } from '../components/DashboardCashPulse';
import { DashboardOperationalAgenda } from '../components/DashboardOperationalAgenda';
import { DashboardPendingActions } from '../components/DashboardPendingActions';
import { DashboardTransactionList } from '../components/DashboardTransactionList';
import { DashboardAiInsights } from '../components/DashboardAiInsights';
import { DashboardSaldoPorConta } from '../components/DashboardSaldoPorConta';
import { DashboardResumoFinanceiro } from '../components/DashboardResumoFinanceiro';
import { DashboardRealizadoVsPlanejado } from '../components/DashboardRealizadoVsPlanejado';
import { DashboardCartoesBreakdown } from '../components/DashboardCartoesBreakdown';
import { DashboardPlanos } from '../components/DashboardPlanos';
import { DashboardInvestimentos } from '../components/DashboardInvestimentos';
import { DateInput } from '../../../components/forms/DateInput';
import { PageState } from '../../../components/states/PageState';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import { dashboardApi } from '../../../services/http/dashboard-api';
import { orcamentosApi } from '../../../services/http/orcamentos-api';
import { formatCurrencyBRL } from '../../../shared/currency';
import { printDashboard } from '../../../shared/export/printDashboard';
import { formatMonthYearBR, todayIso } from '../../../shared/date';
import { InlineError } from '../../../components/states/InlineError';
import { anomaliesSummary, cashPulseSummary } from '../dashboard-summaries';
import { DashboardPrimeirosPassos } from '../components/DashboardPrimeirosPassos';
import { useFaturasDoMes } from '../hooks/useFaturasDoMes';
import { DashboardFreshness } from '../components/DashboardFreshness';
import { invalidateFinanceiro } from '../../../shared/invalidate-financeiro';
import { AlertasAtivosBanner } from '../../alertas/AlertasAtivosBanner';

// Calculado a cada uso (não no carregamento do módulo): um PWA aberto na virada do mês
// precisa passar a considerar o mês novo, e no fuso de Brasília (BUG-50).
function getCurrentReferenceMonth() {
  return todayIso().slice(0, 7);
}

// Saldos (KPI e por conta) seguem a mesma política de cache para não divergirem após uma baixa.
const SALDO_STALE_TIME = 30_000;

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dashboardFetching = useIsFetching({ queryKey: ['dashboard'] }) > 0;
  // Mês e contas ficam na URL (S8): abrir um detalhe e voltar não perde a escolha.
  const [searchParams, setSearchParams] = useSearchParams();
  const mesParam = searchParams.get('mes');
  const referenceMonth = mesParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : getCurrentReferenceMonth();
  const contasParam = searchParams.get('contas');
  const selectedContasBancarias = useMemo(() => (contasParam ? contasParam.split(',').filter(Boolean) : []), [contasParam]);
  const updateParam = useCallback(
    (name: string, value: string) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );
  const setReferenceMonth = (month: string) => updateParam('mes', month === getCurrentReferenceMonth() ? '' : month);
  const setSelectedContasBancarias = (ids: string[]) => updateParam('contas', ids.join(','));

  const contaBancariaIds = selectedContasBancarias.length > 0 ? selectedContasBancarias : undefined;

  const { data: contasBancariasData } = useQuery({
    queryKey: ['contas-bancarias', 'options-dashboard'],
    queryFn: () => cadastrosApi.contasBancarias.listar({ page: 1, pageSize: 200, search: '', ativo: true }),
    staleTime: SALDO_STALE_TIME
  });

  const { data: summary, dataUpdatedAt: summaryUpdatedAt, isFetching: loadingSummary, error: summaryError, isPlaceholderData: summaryIsPlaceholder, refetch: refetchSummary } = useQuery({
    queryKey: ['dashboard', 'resumo', referenceMonth, contaBancariaIds],
    queryFn: () => dashboardApi.obterResumo({ mesReferencia: referenceMonth, contaBancariaIds }),
    staleTime: SALDO_STALE_TIME,
    placeholderData: (prev) => prev
  });

  const { data: cashFlow } = useQuery({
    queryKey: ['dashboard', 'fluxo-caixa', referenceMonth, contaBancariaIds],
    queryFn: () => dashboardApi.obterFluxoCaixa({ mesReferencia: referenceMonth, contaBancariaIds }),
    staleTime: 30_000
  });

  // A saúde consolidada considera todas as contas; a seleção bancária continua no gráfico.
  const cashHealth = useQuery({
    queryKey: ['dashboard', 'fluxo-caixa', referenceMonth, undefined],
    queryFn: () => dashboardApi.obterFluxoCaixa({ mesReferencia: referenceMonth }),
    staleTime: 30_000
  });
  const anomalies = useQuery({
    queryKey: ['dashboard', 'anomalias', referenceMonth],
    queryFn: () => dashboardApi.obterAnomalias(referenceMonth),
    staleTime: 30_000
  });
  const { data: orcamentoData } = useQuery({
    queryKey: ['orcamento', 'dashboard', referenceMonth],
    queryFn: () => orcamentosApi.obterPorCompetencia(referenceMonth),
    staleTime: 5 * 60_000
  });

  const { data: contasGerenciaisData, isPlaceholderData: contasGerenciaisIsPlaceholder } = useQuery({
    queryKey: ['dashboard', 'contas-gerenciais-resumo', referenceMonth],
    queryFn: () => dashboardApi.obterResumoContasGerenciais({ mesReferencia: referenceMonth }),
    staleTime: 30_000,
    placeholderData: (prev) => prev
  });

  // Resultado do mês pela regra única do backend (mesma do relatório, comparar meses e MCP).
  const { data: resultadoMesData, isPlaceholderData: resultadoMesIsPlaceholder } = useQuery({
    queryKey: ['dashboard', 'resultado-mes', referenceMonth],
    queryFn: () => dashboardApi.obterResultadoMes(referenceMonth),
    staleTime: 30_000,
    placeholderData: (prev) => prev
  });

  const { data: faturasDoMes } = useFaturasDoMes(referenceMonth);
  const faturasAbertas = (faturasDoMes?.items ?? []).filter((fatura) => fatura.statusCodigo === 'ABERTA');
  const faturasAbertasSummary = faturasAbertas.length
    ? formatCurrencyBRL(faturasAbertas.reduce((soma, fatura) => soma + fatura.valorTotal, 0))
    : undefined;
  const contaBancariaOptions = (contasBancariasData?.items ?? []).map((c) => ({ label: c.nome, value: c.id }));
  const categoriasEstouradas = (orcamentoData?.itens ?? []).filter((item) => item.estourado);
  // UX-W-05: mensagem fixa em português (o detalhe técnico do Axios não ajuda o usuário).
  const errorMessage = summaryError ? 'Não foi possível carregar o resumo do mês. Os valores abaixo podem estar desatualizados.' : undefined;
  const summaryUnavailable = Boolean(summaryError) && !summary;
  // UX-W-06: ao trocar de mês os números anteriores ficam na tela até a resposta chegar.
  const updatingMonth = summaryIsPlaceholder || contasGerenciaisIsPlaceholder || resultadoMesIsPlaceholder;

  // Sem os números na tela o PDF sairia com zeros ou com o mês anterior sob o título do novo.
  const exportUnavailable = !summary || summaryUnavailable || updatingMonth || !contasGerenciaisData || !resultadoMesData;

  function handleRefresh() {
    invalidateFinanceiro(queryClient);
    void queryClient.invalidateQueries({ queryKey: ['contas-bancarias'] });
  }

  function handleExportPdf() {
    if (exportUnavailable) return;
    const metaMap = new Map(
      (orcamentoData?.itens ?? [])
        .filter((i) => i.valorMeta !== null)
        .map((i) => [i.contaGerencialId, i.valorMeta!])
    );
    printDashboard({
      referenceMonth,
      saldoAtual: summary?.saldoAtual ?? 0,
      totalAPagar: summary?.totalAPagar ?? 0,
      totalAReceber: summary?.totalAReceber ?? 0,
      saldoProjetado: summary?.saldoProjetado ?? 0,
      receitas: resultadoMesData?.receitas ?? 0,
      despesas: resultadoMesData?.despesas ?? 0,
      resultadoMes: resultadoMesData?.saldo ?? 0,
      contas: (contasBancariasData?.items ?? []).filter((c) => c.ativo),
      agenda: summary?.contasAVencer ?? [],
      movimentacoes: (summary?.movimentacoesRecentes ?? []).map((m) => ({
        dataMovimentacao: m.dataMovimentacao,
        observacaoResumida: m.observacaoResumida,
        natureza: String(m.natureza),
        tipo: m.tipo,
        valor: m.valor,
      })),
      despesasCategorias: (contasGerenciaisData?.itens ?? [])
        .filter((i) => i.tipo === 'Despesa')
        .map((i) => ({ descricao: i.descricao, valorTotal: i.valorTotal, meta: metaMap.get(i.contaGerencialId) ?? null })),
    });
  }

  if (loadingSummary && !summary && !cashFlow) {
    return <PageState state="loading" title="Carregando dashboard" />;
  }

  // Vencidas a pagar e a receber ficam separadas: cada faixa leva à lista certa (BUG-44). Quantidade e total
  // vêm do backend: as listas do resumo são amostras e somá-las subestimava o atraso.
  const vencidasPorTipo = [
    { tipo: 'ContaPagar' as const, quantidade: summary?.quantidadeAPagarVencidas ?? 0, total: summary?.totalAPagarVencido ?? 0 },
    { tipo: 'ContaReceber' as const, quantidade: summary?.quantidadeAReceberVencidas ?? 0, total: summary?.totalAReceberVencido ?? 0 },
  ];

  const resultadoMes = resultadoMesData?.saldo;
  const diasCriticos = (cashFlow?.itens ?? []).filter((item) => item.riscoSaldoNegativo).length;
  const totalSinaisCobranca = anomalies.data?.completo && anomalies.data.mesReferencia === referenceMonth ? anomalies.data.itens.length : undefined;

  // No celular (< md) as grades viram `display: contents` e a ordem é definida por `max-md:order-*`:
  // resumo e pendências primeiro, seções secundárias recolhidas no fim. A partir de `md` vale a ordem do DOM.
  const mobileGridClass = 'max-md:contents md:grid md:gap-6';

  return (
    <>
      <div className="flex flex-col gap-3 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="empty:hidden max-md:order-1">
          <DashboardPrimeirosPassos />
        </div>
        <div className="flex items-center gap-2 max-md:order-1 md:flex-wrap md:justify-end md:gap-3">
          {contaBancariaOptions.length > 0 && (
            <div className="min-w-0 flex-1 md:w-[220px] md:flex-none md:shrink-0">
              <MultiSelectFilter
                ariaLabel="Filtrar por conta bancária"
                placeholder="Todas as contas"
                options={contaBancariaOptions}
                value={selectedContasBancarias}
                onChange={setSelectedContasBancarias}
                icon={<span className="material-symbols-outlined text-sm">account_balance</span>}
                searchable
              />
            </div>
          )}

          <div className="w-36 shrink-0 md:w-[200px]">
            <DateInput
              compact
              mode="month"
              ariaLabel="Mês de referência do dashboard"
              value={referenceMonth}
              onChange={(value) => setReferenceMonth(value || getCurrentReferenceMonth())}
            />
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={handleExportPdf}
            disabled={exportUnavailable}
            title={exportUnavailable ? 'Aguarde os dados do mês carregarem para exportar.' : undefined}
            aria-label="Exportar PDF"
            className="shrink-0 max-md:w-11 max-md:gap-0 max-md:!px-0"
            icon={<span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>download</span>}
          >
            <span className="max-md:sr-only">Exportar PDF</span>
          </Button>
        </div>

        <DashboardFreshness
          className="max-md:order-2"
          updatedAt={summaryUpdatedAt}
          refreshing={dashboardFetching}
          onRefresh={handleRefresh}
        />

        {errorMessage && (
          <InlineError className="max-md:order-3" message={errorMessage} onRetry={() => void refetchSummary()} />
        )}

        {updatingMonth && (
          <p role="status" className="max-md:order-2 m-0 flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
            <span aria-hidden="true" className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />
            Atualizando para {formatMonthYearBR(referenceMonth)}…
          </p>
        )}

        <AlertasAtivosBanner className="max-md:order-3" />

        {categoriasEstouradas.length > 0 && (
          <Link
            to="/orcamento"
            className="max-md:order-3 bg-error/10 border border-error/30 px-3 py-2.5 md:p-4 rounded-2xl flex items-center justify-between gap-3 !text-error hover:bg-error/15 hover:!text-error transition-all animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>savings</span>
              <span className="text-xs md:text-sm font-bold max-md:line-clamp-2">
                {categoriasEstouradas.length === 1 ? '1 categoria estourou' : `${categoriasEstouradas.length} categorias estouraram`} a meta de orçamento deste mês:{' '}
                {categoriasEstouradas.map((item) => item.contaGerencialDescricao).join(', ')}
              </span>
            </div>
            <span className="max-md:hidden text-xs font-bold uppercase tracking-wider">Ver orçamento →</span>
            <span className="material-symbols-outlined shrink-0 text-xl md:!hidden" aria-hidden="true">chevron_right</span>
          </Link>
        )}

        {vencidasPorTipo.filter((faixa) => faixa.quantidade > 0).map((faixa) => (
          <Link
            key={faixa.tipo}
            to={faixa.tipo === 'ContaPagar' ? '/contas-pagar?status=VENCIDA' : '/contas-receber?status=VENCIDA'}
            className="max-md:order-3 bg-error/10 border border-error/30 px-3 py-2.5 md:p-4 rounded-2xl flex items-center justify-between gap-3 !text-error hover:bg-error/15 hover:!text-error transition-all animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">notification_important</span>
              <span className="text-xs md:text-sm font-bold">
                {faixa.quantidade === 1 ? '1 conta' : `${faixa.quantidade} contas`} {faixa.tipo === 'ContaPagar' ? 'a pagar' : 'a receber'}{' '}
                {faixa.quantidade === 1 ? 'vencida' : 'vencidas'} somando{' '}
                {formatCurrencyBRL(faixa.total)}
              </span>
            </div>
            <span className="max-md:hidden text-xs font-bold uppercase tracking-wider">Resolver agora →</span>
            <span className="material-symbols-outlined shrink-0 text-xl md:!hidden" aria-hidden="true">chevron_right</span>
          </Link>
        ))}

        <div className="max-md:order-2">
          <DashboardKpiGrid
            saldoAtual={summaryUnavailable ? null : summary?.saldoAtual ?? 0}
            totalAPagar={summaryUnavailable ? null : summary?.totalAPagar ?? 0}
            totalAReceber={summaryUnavailable ? null : summary?.totalAReceber ?? 0}
            saldoProjetado={summaryUnavailable ? null : summary?.saldoProjetado ?? 0}
            numContasPendentes={summary?.quantidadeAPagar ?? 0}
            updating={summaryIsPlaceholder}
          />
        </div>

        <div className={`${mobileGridClass} md:grid-cols-2 lg:grid-cols-3`}>
          {/* No celular as faturas já aparecem em Pendências (com a urgência): aqui ficam recolhidas. */}
          <DashboardCollapsibleSection
            title="Faturas em aberto"
            icon="credit_card"
            summary={faturasAbertasSummary}
            className="max-md:order-5"
          >
            <DashboardFaturasCartao competencia={referenceMonth} />
          </DashboardCollapsibleSection>
          <div className="max-md:order-6 md:contents">
            <DashboardSaldoPorConta
              contas={(contasBancariasData?.items ?? []).filter(
                (conta) => !contaBancariaIds || contaBancariaIds.includes(conta.id)
              )}
            />
          </div>
          <DashboardCollapsibleSection
            title="Lançamentos recentes"
            icon="receipt_long"
            summary={summary?.movimentacoesRecentes.length ? `${summary.movimentacoesRecentes.length}` : undefined}
            className="max-md:order-9"
          >
            <div className="lg:col-span-1">
              <DashboardTransactionList
                movimentacoes={summary?.movimentacoesRecentes ?? []}
                onViewAll={() => {
                  const [year, month] = referenceMonth.split('-');
                  const lastDay = new Date(Number(year), Number(month), 0).getDate();
                  navigate(`/movimentacoes?dataInicial=${referenceMonth}-01&dataFinal=${referenceMonth}-${lastDay}`);
                }}
              />
            </div>
          </DashboardCollapsibleSection>
        </div>

        <div className="max-md:order-7">
          <DashboardCashHealth data={cashHealth.data} referenceMonth={referenceMonth} loading={cashHealth.isFetching} error={cashHealth.isError} onRetry={() => void cashHealth.refetch()} />
        </div>

        <p className="order-8 mt-2 px-1 text-[11px] font-bold uppercase tracking-widest text-on-surface-variant md:hidden">
          Mais detalhes
        </p>

        <DashboardCollapsibleSection
          title="Alertas de cobranças"
          icon="policy"
          summary={anomaliesSummary(totalSinaisCobranca)}
          className="max-md:order-9"
        >
          <DashboardAnomalies data={anomalies.data} referenceMonth={referenceMonth} loading={anomalies.isFetching} error={anomalies.isError} onRetry={() => void anomalies.refetch()} />
        </DashboardCollapsibleSection>

        <div className={`${mobileGridClass} md:grid-cols-2 lg:grid-cols-3`}>
          <DashboardCollapsibleSection
            title="Cash Pulse"
            icon="bar_chart"
            summary={cashPulseSummary((cashFlow?.itens ?? []).length, diasCriticos)}
            className="max-md:order-9"
          >
            <DashboardCashPulse items={cashFlow?.itens ?? []} />
          </DashboardCollapsibleSection>
          <DashboardCollapsibleSection
            title="Agenda"
            icon="calendar_month"
            summary={summary?.contasAVencer.length ? `${summary.contasAVencer.length} a vencer` : undefined}
            className="max-md:order-9"
          >
            <DashboardOperationalAgenda items={summary?.contasAVencer ?? []} referenceMonth={referenceMonth} />
          </DashboardCollapsibleSection>
          {/* Linha inteira: antes ficava sozinha numa coluna, com 2/3 da linha vazios. */}
          <div className="max-md:order-4 md:col-span-2 lg:col-span-3">
            <DashboardPendingActions
              vencidas={summary?.contasVencidas ?? []}
              aVencer={summary?.contasAVencer ?? []}
              totais={{
                totalAPagar: summary?.totalAPagar ?? 0,
                totalAReceber: summary?.totalAReceber ?? 0,
                totalAPagarVencido: summary?.totalAPagarVencido ?? 0,
                totalAReceberVencido: summary?.totalAReceberVencido ?? 0,
                quantidadeVencidas: summary?.quantidadeVencidas ?? 0,
              }}
            />
          </div>
        </div>

        <div className={`${mobileGridClass} md:grid-cols-2 lg:grid-cols-3`}>
          <DashboardCollapsibleSection
            title="Receitas vs Despesas"
            icon="monitoring"
            summary={resultadoMes === undefined ? undefined : formatCurrencyBRL(resultadoMes)}
            className="max-md:order-9"
          >
            <DashboardResumoFinanceiro data={resultadoMesData} referenceMonth={referenceMonth} />
          </DashboardCollapsibleSection>
          <DashboardCollapsibleSection title="Despesas por categoria" icon="savings" className="max-md:order-9">
            <DashboardRealizadoVsPlanejado
              contasGerenciais={contasGerenciaisData?.itens ?? []}
              orcamento={orcamentoData}
            />
          </DashboardCollapsibleSection>
          <DashboardCollapsibleSection title="Faturas do mês por cartão" icon="credit_card" className="max-md:order-9">
            <DashboardCartoesBreakdown competencia={referenceMonth} />
          </DashboardCollapsibleSection>
        </div>

        <div className={`${mobileGridClass} md:grid-cols-2`}>
          <DashboardCollapsibleSection title="Planos e Metas" icon="flag" className="max-md:order-9">
            <DashboardPlanos />
          </DashboardCollapsibleSection>
          <DashboardCollapsibleSection title="Investimentos" icon="trending_up" className="max-md:order-9">
            <DashboardInvestimentos />
          </DashboardCollapsibleSection>
        </div>

        <DashboardCollapsibleSection title="Análise do mês (IA)" icon="psychology" className="max-md:order-9">
          <DashboardAiInsights mesReferencia={referenceMonth} />
        </DashboardCollapsibleSection>
      </div>
    </>
  );
}
