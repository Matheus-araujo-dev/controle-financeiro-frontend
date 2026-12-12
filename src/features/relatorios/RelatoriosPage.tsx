import { useMemo } from 'react';
import { useReportUrlState, useReportUrlTextState } from './use-report-url-state';
import { useReportData } from './use-report-data';
import { pickSingleSelection } from './report-data';
import { useReportSearch } from './use-report-search';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../../components/ui/Button';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { PageState } from '../../components/states/PageState';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { downloadReportWorkbook } from './report-export';
import {
  ativoOptions,
  comparativoMesesOptions,
  compraPrioridadeOptions,
  compraStatusOptions,
  contaTipoOptions,
  faturaStatusOptions,
  fluxoDiasOptions,
  inadimplenciaTipoOptions,
  lancamentosStatusOptions,
  lancamentosTipoOptions,
  origemLabels,
  origemOptions,
  recorrenciaTipoOptions,
  reportGroups,
  reportTabs,
  statusLabels,
  statusPrevisaoOptions,
  type ReportKey
} from './relatorios-config';
import {
  agingBucket,
  buildAlertas,
  buildExportDefinition,
  buildInadimplenciaRows,
  exportarPdf,
  buildLancamentosRows,
  getCurrentReferenceMonth,
  getRecorrenciaTipoLabel,
  selectedLabels
} from './relatorios-helpers';
import type { ReportState } from './relatorios-config';
import { AlertCard, FilterCombo, FilterInput, MetricCard, ReportTable } from './relatorios-components';


// Valor mensal das recorrências vigentes de um tipo; pagar e receber não se somam (BUG-44).
function somaRecorrencias(items: Array<{ ativa: boolean; encerrada?: boolean; contaOrigemTipo: string; valorLiquido: number }>, tipo: 'ContaPagar' | 'ContaReceber') {
  return items.filter((item) => item.ativa && !item.encerrada && item.contaOrigemTipo === tipo).reduce((total, item) => total + item.valorLiquido, 0);
}

export function RelatoriosPage() {
  const [activeReport, setActiveReport] = useReportUrlState<ReportKey>('activeReport', 'geral', value => reportTabs.some(tab => tab.key === value));
  const [referenceMonth, setReferenceMonth] = useReportUrlState<string>('referenceMonth', getCurrentReferenceMonth(), value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value));

  // Fluxo de caixa filters
  const [fluxoDias, setFluxoDias] = useReportUrlState<string>('fluxoDias', '30', value => fluxoDiasOptions.some(option => option.value === value));

  // Contas gerenciais / análises
  const [contaTipo, setContaTipo] = useReportUrlState<string[]>('contaTipo', []);
  const [contasGerenciaisSearch, setContasGerenciaisSearch] = useReportUrlTextState('contasGerenciaisSearch');
  const deferredContasGerenciaisSearch = useReportSearch(contasGerenciaisSearch);

  // Responsáveis
  const [responsaveisSearch, setResponsaveisSearch] = useReportUrlTextState('responsaveisSearch');
  const deferredResponsaveisSearch = useReportSearch(responsaveisSearch);

  // Previsões
  const [previsaoOrigem, setPrevisaoOrigem] = useReportUrlState<string[]>('previsaoOrigem', []);
  const [previsaoStatus, setPrevisaoStatus] = useReportUrlState<string[]>('previsaoStatus', []);

  // Inadimplência
  const [inadimplenciaTipo, setInadimplenciaTipo] = useReportUrlState<string[]>('inadimplenciaTipo', []);
  const [inadimplenciaSearch, setInadimplenciaSearch] = useReportUrlTextState('inadimplenciaSearch');
  const deferredInadimplenciaSearch = useReportSearch(inadimplenciaSearch);

  // Faturas
  const [faturaSearch, setFaturaSearch] = useReportUrlTextState('faturaSearch');
  const [faturaStatus, setFaturaStatus] = useReportUrlState<string[]>('faturaStatus', []);
  const [faturaCartaoId, setFaturaCartaoId] = useReportUrlState<string>('faturaCartaoId', '');
  const deferredFaturaSearch = useReportSearch(faturaSearch);

  // Recorrências
  const [recorrenciaSearch, setRecorrenciaSearch] = useReportUrlTextState('recorrenciaSearch');
  const [recorrenciaTipo, setRecorrenciaTipo] = useReportUrlState<string[]>('recorrenciaTipo', []);
  const [recorrenciaAtiva, setRecorrenciaAtiva] = useReportUrlState<string[]>('recorrenciaAtiva', []);
  const deferredRecorrenciaSearch = useReportSearch(recorrenciaSearch);

  // Compras planejadas
  const [compraSearch, setCompraSearch] = useReportUrlTextState('compraSearch');
  const [compraStatus, setCompraStatus] = useReportUrlState<string[]>('compraStatus', []);
  const [compraPrioridade, setCompraPrioridade] = useReportUrlState<string[]>('compraPrioridade', []);
  const deferredCompraSearch = useReportSearch(compraSearch);

  // Comparativo
  const [comparativoMeses, setComparativoMeses] = useReportUrlState<string>('comparativoMeses', '6', value => comparativoMesesOptions.some(option => option.value === value));

  // Responsável (filtro compartilhado): o seletor aparece em Contas gerenciais, Inadimplência, Recorrências
  // e Compras; DRE e Análises usam os mesmos dados de Contas gerenciais, então herdam a pessoa escolhida lá.
  const [responsavelId, setResponsavelId] = useReportUrlState<string>('responsavelId', '');

  // Lançamentos (a pagar/receber)
  const [lancamentosTipo, setLancamentosTipo] = useReportUrlState<string[]>('lancamentosTipo', []);
  const [lancamentosStatus, setLancamentosStatus] = useReportUrlState<string[]>('lancamentosStatus', []);
  const [lancamentosResponsavelId, setLancamentosResponsavelId] = useReportUrlState<string>('lancamentosResponsavelId', '');
  const [lancamentosSearch, setLancamentosSearch] = useReportUrlTextState('lancamentosSearch');
  const deferredLancamentosSearch = useReportSearch(lancamentosSearch);

  const { data, loading, errors, ready } = useReportData(activeReport, {
    referenceMonth,
    fluxoDias,
    contaTipo,
    responsavelId,
    previsaoOrigem,
    previsaoStatus,
    inadimplenciaTipo,
    deferredInadimplenciaSearch,
    faturaStatus,
    deferredFaturaSearch,
    recorrenciaTipo,
    recorrenciaAtiva,
    deferredRecorrenciaSearch,
    compraStatus,
    compraPrioridade,
    deferredCompraSearch,
    comparativoMeses,
    lancamentosTipo,
    lancamentosStatus,
    lancamentosResponsavelId,
    deferredLancamentosSearch
  });
  const searchPending = contasGerenciaisSearch !== deferredContasGerenciaisSearch || responsaveisSearch !== deferredResponsaveisSearch || inadimplenciaSearch !== deferredInadimplenciaSearch || faturaSearch !== deferredFaturaSearch || recorrenciaSearch !== deferredRecorrenciaSearch || compraSearch !== deferredCompraSearch || lancamentosSearch !== deferredLancamentosSearch;
  // UX-W-05: uma única mensagem em português; o detalhe técnico das fontes não ajuda o usuário.
  const errorMessage = errors.length ? 'Não foi possível carregar todas as fontes deste relatório.' : undefined;
  const money = (value: number | undefined) => (data.resumo ? formatCurrencyBRL(value ?? 0) : '—');

  const responsaveis = useMemo(() => data.responsaveis?.itens ?? [], [data.responsaveis]);
  const contasGerenciais = useMemo(() => data.contasGerenciais?.itens ?? [], [data.contasGerenciais]);
  const fluxoItens = data.fluxoCaixa?.itens ?? [];
  const previsoes = useMemo(() => data.previsoes?.itens ?? [], [data.previsoes]);
  const inadimplenciaRows = useMemo(() => buildInadimplenciaRows(data), [data]);
  const alertas = useMemo(() => buildAlertas(data), [data]);
  const faturas = useMemo(() => data.faturas?.items ?? [], [data.faturas]);
  const recorrencias = useMemo(() => data.recorrencias?.items ?? [], [data.recorrencias]);
  const compras = data.compras?.items ?? [];
  const cartoes = useMemo(() => data.cartoes ?? [], [data.cartoes]);

  // Client-side derived filters
  const responsaveisFiltrados = useMemo(() => {
    const q = deferredResponsaveisSearch.toLowerCase();
    return q ? responsaveis.filter((r) => r.responsavelNome.toLowerCase().includes(q)) : responsaveis;
  }, [responsaveis, deferredResponsaveisSearch]);

  const contasGerenciaisFiltradas = useMemo(() => {
    const q = deferredContasGerenciaisSearch.toLowerCase();
    return q
      ? contasGerenciais.filter(
          (c) => c.descricao.toLowerCase().includes(q) || (c.codigo ?? '').toLowerCase().includes(q)
        )
      : contasGerenciais;
  }, [contasGerenciais, deferredContasGerenciaisSearch]);

  const faturasFiltradas = useMemo(
    () => (faturaCartaoId ? faturas.filter((f) => f.cartaoId === faturaCartaoId) : faturas),
    [faturas, faturaCartaoId]
  );

  const responsavelOptions = useMemo(
    () => (data.responsaveis?.itens ?? []).map((r) => ({ value: r.responsavelId ?? '', label: r.responsavelNome })),
    [data.responsaveis]
  );

  const recorrenciasFiltradas = useMemo(() => {
    if (!responsavelId) return recorrencias;
    const option = responsavelOptions.find((o) => o.value === responsavelId);
    if (!option) return recorrencias;
    // O responsável da recorrência é a pessoa secundária (pagador da conta a pagar, recebedor da a receber).
    const name = option.label.toLowerCase();
    return recorrencias.filter((r) => r.pessoaSecundariaNome?.toLowerCase() === name);
  }, [recorrencias, responsavelId, responsavelOptions]);

  const lancamentosRows = useMemo(
    () => buildLancamentosRows({ contasPagarLancamentos: data.contasPagarLancamentos, contasReceberLancamentos: data.contasReceberLancamentos }),
    [data.contasPagarLancamentos, data.contasReceberLancamentos]
  );

  const maiorDespesaResponsavel = Math.max(1, ...responsaveisFiltrados.map((item) => item.totalDespesas));
  const maiorContaGerencial = Math.max(1, ...contasGerenciaisFiltradas.map((item) => item.valorTotal));
  const fluxosComRisco = fluxoItens.filter((item) => item.riscoSaldoNegativo).length;

  const previsaoResumo = useMemo(() => {
    return previsoes.reduce(
      (acc, item) => {
        if (item.tipoMovimentacao === 'Entrada') {
          acc.entradas += item.valorTotal;
        } else {
          acc.saidas += item.valorTotal;
        }
        acc.quantidade += item.quantidadeItens;
        return acc;
      },
      { entradas: 0, saidas: 0, quantidade: 0 }
    );
  }, [previsoes]);

  const inadimplenciaResumo = useMemo(() => {
    return inadimplenciaRows.reduce(
      (acc, item) => {
        acc.valor += item.valor;
        acc.maiorAtraso = Math.max(acc.maiorAtraso, item.dias);
        acc.faixas[agingBucket(item.dias)] = (acc.faixas[agingBucket(item.dias)] ?? 0) + item.valor;
        return acc;
      },
      { valor: 0, maiorAtraso: 0, faixas: {} as Record<string, number> }
    );
  }, [inadimplenciaRows]);

  // Cartões tab derived data
  const cartaoOptions = useMemo(
    () => cartoes.map((c) => ({ value: c.id, label: `${c.nome} (${c.numeroFinal})` })),
    [cartoes]
  );

  const faturasPorCartao = useMemo(() => {
    const map = new Map<string, typeof faturas[number]>();
    for (const f of faturas) {
      if (f.cartaoId) map.set(f.cartaoId, f);
    }
    return map;
  }, [faturas]);

  const cartoesAtivos = useMemo(() => cartoes.filter((c) => c.ativo), [cartoes]);
  const totalDisponivel = useMemo(
    () => cartoesAtivos.reduce((sum, c) => sum + (c.limiteDisponivel ?? 0), 0),
    [cartoesAtivos]
  );
  const totalFaturaMes = useMemo(
    () => faturas.reduce((sum, f) => sum + f.valorTotal, 0),
    [faturas]
  );

  const responsavelLabel = (id: string) => responsavelOptions.find((option) => option.value === id)?.label ?? id;

  /** Filtros aplicados na aba ativa, registrados na planilha exportada. */
  function activeExportFilters(): Array<[string, string]> {
    const pairs: Array<[string, string | undefined]> = [];
    switch (activeReport) {
      case 'responsaveis':
        pairs.push(['Busca', responsaveisSearch]);
        break;
      case 'contas-gerenciais':
        pairs.push(['Tipo', selectedLabels(contaTipo, contaTipoOptions)], ['Responsável', responsavelId && responsavelLabel(responsavelId)], ['Busca', contasGerenciaisSearch]);
        break;
      case 'analises':
        pairs.push(['Tipo', selectedLabels(contaTipo, contaTipoOptions)], ['Responsável', responsavelId && responsavelLabel(responsavelId)]);
        break;
      case 'dre':
        pairs.push(['Responsável', responsavelId && responsavelLabel(responsavelId)]);
        break;
      case 'fluxo-caixa':
        pairs.push(['Horizonte', `${fluxoDias} dias`]);
        break;
      case 'previsoes':
        pairs.push(['Origem', selectedLabels(previsaoOrigem, origemOptions)], ['Status', selectedLabels(previsaoStatus, statusPrevisaoOptions)]);
        break;
      case 'inadimplencia':
        pairs.push(['Tipo', selectedLabels(inadimplenciaTipo, inadimplenciaTipoOptions)], ['Responsável', responsavelId && responsavelLabel(responsavelId)], ['Busca', inadimplenciaSearch]);
        break;
      case 'faturas':
        pairs.push(['Status', selectedLabels(faturaStatus, faturaStatusOptions)], ['Cartão', faturaCartaoId && (cartaoOptions.find((option) => option.value === faturaCartaoId)?.label ?? faturaCartaoId)], ['Busca', faturaSearch]);
        break;
      case 'recorrencias':
        pairs.push(['Tipo', selectedLabels(recorrenciaTipo, recorrenciaTipoOptions)], ['Situação', selectedLabels(recorrenciaAtiva, ativoOptions)], ['Responsável', responsavelId && responsavelLabel(responsavelId)], ['Busca', recorrenciaSearch]);
        break;
      case 'compras':
        pairs.push(['Status', selectedLabels(compraStatus, compraStatusOptions)], ['Prioridade', selectedLabels(compraPrioridade, compraPrioridadeOptions)], ['Responsável', responsavelId && responsavelLabel(responsavelId)], ['Busca', compraSearch]);
        break;
      case 'lancamentos':
        pairs.push(['Tipo', selectedLabels(lancamentosTipo, lancamentosTipoOptions)], ['Status', selectedLabels(lancamentosStatus, lancamentosStatusOptions)], ['Responsável', lancamentosResponsavelId && responsavelLabel(lancamentosResponsavelId)], ['Busca', lancamentosSearch]);
        break;
      case 'comparativo':
        pairs.push(['Período', `Últimos ${comparativoMeses} meses`]);
        break;
      default:
        break;
    }
    return pairs.filter((pair): pair is [string, string] => Boolean(pair[1]));
  }

  function handleExportExcel() {
    // A planilha leva as mesmas listas filtradas no cliente que a tela exibe.
    const exportData: ReportState = { ...data };
    if (activeReport === 'responsaveis' && data.responsaveis) exportData.responsaveis = { ...data.responsaveis, itens: responsaveisFiltrados };
    if (activeReport === 'contas-gerenciais' && data.contasGerenciais) exportData.contasGerenciais = { ...data.contasGerenciais, itens: contasGerenciaisFiltradas };
    if (activeReport === 'faturas' && data.faturas) exportData.faturas = { ...data.faturas, items: faturasFiltradas };
    if (activeReport === 'recorrencias' && data.recorrencias) exportData.recorrencias = { ...data.recorrencias, items: recorrenciasFiltradas };
    downloadReportWorkbook(buildExportDefinition(activeReport, referenceMonth, exportData, activeExportFilters()));
  }

  if (loading && !data.resumo) {
    return <PageState state="loading" title="Carregando relatórios" />;
  }

  return (
    <div className="printable-report space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <p className="max-w-2xl text-sm text-on-surface-variant">
          Leitura gerencial do período com base em lançamentos, rateios, responsáveis, previsões, faturas e compras planejadas.
        </p>

        <div className="report-actions flex flex-col gap-3">
          <DateInput
            compact
            mode="month"
            ariaLabel="Mês de referência do relatório"
            value={referenceMonth}
            onChange={(value) => setReferenceMonth(value || getCurrentReferenceMonth())}
            className="min-w-[220px]"
          />
          <div className="flex gap-3">
            <Button
              type="button"
              variant="primary"
              className="flex-1"
              disabled={!ready || searchPending}
              onClick={handleExportExcel}
              icon={<span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>table_view</span>}
            >
              Excel
            </Button>
            <Button
              type="button"
              variant="primary"
              className="flex-1"
              disabled={!ready || searchPending}
              onClick={exportarPdf}
              icon={<span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>picture_as_pdf</span>}
            >
              PDF
            </Button>
          </div>
        </div>
      </div>

      {errorMessage ? (
        <div role="alert" className="rounded-2xl border border-error/30 bg-error/10 p-4 text-sm font-bold text-error">
          <p className="m-0">{errorMessage}</p>
          <p className="m-0 mt-1 font-medium">Dados incompletos: a exportação ficará disponível após atualizar todas as fontes deste relatório.</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard label="Saldo atual" value={money(data.resumo?.saldoAtual)} tone={(data.resumo?.saldoAtual ?? 0) < 0 ? 'danger' : 'success'} />
        <MetricCard label="A pagar" value={money(data.resumo?.totalAPagar)} tone="danger" />
        <MetricCard label="A receber" value={money(data.resumo?.totalAReceber)} tone="success" />
        <MetricCard
          label="Saldo projetado"
          value={money(data.resumo?.saldoProjetado)}
          tone={data.resumo?.riscoSaldoNegativo ? 'danger' : 'neutral'}
          hint={data.resumo?.riscoSaldoNegativo ? 'Há risco de saldo negativo.' : undefined}
        />
      </div>

      <div className="report-tabs rounded-2xl border border-on-surface/5 bg-surface-container-low p-4 space-y-4">
        {reportGroups.map((group) => (
          <div key={group.group}>
            <div className="flex items-center gap-2 mb-2 px-1">
              <span className="material-symbols-outlined text-sm text-on-surface-variant">{group.icon}</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">{group.group}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              {group.tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={activeReport === tab.key}
                  onClick={() => setActiveReport(tab.key)}
                  className={`inline-flex flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    activeReport === tab.key
                      ? 'bg-primary/20 text-primary'
                      : 'text-on-surface-variant hover:bg-primary/10 hover:text-primary'
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <span className="material-symbols-outlined text-base">{tab.icon}</span>
                    {tab.label}
                  </span>
                  {tab.description && (
                    <span className="text-[11px] font-normal text-on-surface-variant/70 pl-7">{tab.description}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {loading || searchPending ? <div role="status" className="text-sm font-bold text-primary">Atualizando relatórios...</div> : null}

      {/* ── Visão geral ─────────────────────────────────────────────────────── */}
      {activeReport === 'geral' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <MetricCard
              label="Contas vencidas"
              value={data.resumo?.contasVencidas.length ?? 0}
              tone={(data.resumo?.contasVencidas.length ?? 0) > 0 ? 'danger' : 'success'}
              hint={formatCurrencyBRL(data.resumo?.contasVencidas.reduce((total, item) => total + item.valor, 0) ?? 0)}
            />
            <MetricCard label="Próximos vencimentos" value={data.resumo?.contasAVencer.length ?? 0} />
            <MetricCard label="Movimentações recentes" value={data.resumo?.movimentacoesRecentes.length ?? 0} />
          </div>

          <ReportTable headers={['Descrição', 'Pessoa', 'Vencimento', 'Status', 'Valor']} emptyText="Nenhuma conta vencida no período" rows={data.resumo?.contasVencidas.length
                  ? data.resumo.contasVencidas.map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold">{item.descricao}</span>,
                          <span key="cell1" className="text-on-surface-variant">{item.pessoaNome}</span>,
                          <span key="cell2" className="text-error">{formatDateBR(item.dataVencimento)}</span>,
                          <span key="cell3">{item.statusNome}</span>,
                          <span key="cell4" className="font-bold text-error">{formatCurrencyBRL(item.valor)}</span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Responsáveis ────────────────────────────────────────────────────── */}
      {activeReport === 'responsaveis' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FilterInput
              label="Busca por responsável"
              value={responsaveisSearch}
              onChange={setResponsaveisSearch}
              placeholder="Nome do responsável"
            />
          </div>
          {responsaveisFiltrados.length === 0 ? (
            <PageState state="empty" title="Nenhum lançamento no período" subtitle="Ajuste o mês de referência ou registre lançamentos com responsável." />
          ) : (
            responsaveisFiltrados.map((item) => (
              <div key={item.responsavelId ?? 'sem-responsavel'} className="space-y-3 rounded-2xl border border-on-surface/5 bg-surface-container px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 font-black text-primary">
                      {item.responsavelNome.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-base font-bold text-on-surface">{item.responsavelNome}</div>
                      <div className="text-xs text-on-surface-variant">{item.quantidadeLancamentos} lançamento(s)</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-5 text-right md:grid-cols-4">
                    <MetricInline label="Despesas" value={formatCurrencyBRL(item.totalDespesas)} tone="danger" />
                    <MetricInline label="Cartão" value={formatCurrencyBRL(item.totalDespesasCartao)} tone="warning" />
                    <MetricInline label="Receitas" value={formatCurrencyBRL(item.totalReceitas)} tone="success" />
                    <MetricInline label="Saldo" value={formatCurrencyBRL(item.saldoLiquido)} />
                  </div>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-on-surface/5">
                  <div className="h-full bg-tertiary" style={{ width: `${(item.totalDespesasCartao / maiorDespesaResponsavel) * 100}%` }} />
                  <div
                    className="h-full bg-primary/70"
                    style={{ width: `${((item.totalDespesas - item.totalDespesasCartao) / maiorDespesaResponsavel) * 100}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* ── Contas gerenciais ───────────────────────────────────────────────── */}
      {activeReport === 'contas-gerenciais' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Receitas" value={formatCurrencyBRL(data.contasGerenciais?.totalReceitas ?? 0)} tone="success" />
            <MetricCard label="Despesas" value={formatCurrencyBRL(data.contasGerenciais?.totalDespesas ?? 0)} tone="danger" />
            <MetricCard label="Saldo" value={formatCurrencyBRL(data.contasGerenciais?.saldo ?? 0)} />
            <FilterCombo label="Tipo" value={contaTipo} onChange={setContaTipo} options={contaTipoOptions} ariaLabel="Tipo de conta gerencial" />
            <FilterCombo
              label="Responsável"
              value={responsavelId ? [responsavelId] : []}
              onChange={(v) => setResponsavelId(pickSingleSelection(responsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (contas gerenciais)"
            />
            <div className="md:col-span-3">
              <FilterInput
                label="Busca"
                value={contasGerenciaisSearch}
                onChange={setContasGerenciaisSearch}
                placeholder="Descrição ou código da conta"
              />
            </div>
          </div>

          <div className="space-y-4">
            {contasGerenciaisFiltradas.length === 0 ? (
              <PageState
                state="empty"
                title="Nenhuma conta gerencial com movimento"
                subtitle="Ajuste o tipo ou o mês de referência para buscar lançamentos rateados."
              />
            ) : (
              contasGerenciaisFiltradas.map((item) => (
                <div key={item.contaGerencialId} className="rounded-2xl border border-on-surface/5 bg-surface-container p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="font-bold text-on-surface">
                        {item.codigo ? `${item.codigo} - ` : ''}
                        {item.descricao}
                      </div>
                      <div className="text-xs text-on-surface-variant">
                        {item.quantidadeLancamentos} lançamento(s) · última movimentação em {formatDateBR(item.ultimaDataLancamento)}
                      </div>
                    </div>
                    <div className={`font-headline text-xl font-extrabold ${item.tipo === 'Receita' ? 'text-primary' : 'text-error'}`}>
                      {formatCurrencyBRL(item.valorTotal)}
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-on-surface/5">
                    <div
                      className={item.tipo === 'Receita' ? 'h-full bg-primary' : 'h-full bg-error'}
                      style={{ width: `${(item.valorTotal / maiorContaGerencial) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* ── Fluxo de caixa ──────────────────────────────────────────────────── */}
      {activeReport === 'fluxo-caixa' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Dias projetados" value={data.fluxoCaixa?.dias ?? 0} />
            <MetricCard label="Dias com risco" value={fluxosComRisco} tone={fluxosComRisco > 0 ? 'danger' : 'success'} />
            <MetricCard
              label="Saldo final do período"
              value={formatCurrencyBRL(fluxoItens.at(-1)?.saldoFinalPrevisto ?? 0)}
              tone={(fluxoItens.at(-1)?.saldoFinalPrevisto ?? 0) < 0 ? 'danger' : 'neutral'}
            />
            <div className="space-y-2">
              <label className="px-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Horizonte</label>
              <ComboBox value={fluxoDias} onChange={setFluxoDias} options={fluxoDiasOptions} aria-label="Horizonte do fluxo de caixa" />
            </div>
          </div>

          <ReportTable headers={['Data', 'Saldo inicial', 'Entradas', 'Saídas', 'Saldo final', 'Risco']} emptyText="Nenhuma projeção de fluxo encontrada" rows={fluxoItens.length
                  ? fluxoItens.map((item, rowIndex) => (({
                      id: String(rowIndex), className: item.riscoSaldoNegativo ? 'bg-error/5 hover:bg-error/10' : 'hover:bg-primary/5', cells: [
                          <span key="cell0" className="font-bold">{formatDateBR(item.data)}</span>,
                          <span key="cell1">{formatCurrencyBRL(item.saldoInicial)}</span>,
                          <span key="cell2" className="text-primary">{formatCurrencyBRL(item.entradasPrevistas)}</span>,
                          <span key="cell3" className="text-error">{formatCurrencyBRL(item.saidasPrevistas)}</span>,
                          <span key="cell4" className="font-bold">{formatCurrencyBRL(item.saldoFinalPrevisto)}</span>,
                          <span key="cell5" className={`font-bold ${item.riscoSaldoNegativo ? 'text-error' : 'text-primary'}`}>
                                          {item.riscoSaldoNegativo ? 'Saldo negativo' : 'Normal'}
                                        </span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Previsões ───────────────────────────────────────────────────────── */}
      {activeReport === 'previsoes' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <MetricCard label="Entradas previstas" value={formatCurrencyBRL(previsaoResumo.entradas)} tone="success" />
            <MetricCard label="Saídas previstas" value={formatCurrencyBRL(previsaoResumo.saidas)} tone="danger" />
            <MetricCard label="Saldo previsto" value={formatCurrencyBRL(previsaoResumo.entradas - previsaoResumo.saidas)} />
            <FilterCombo label="Origem" value={previsaoOrigem} onChange={setPrevisaoOrigem} options={origemOptions} ariaLabel="Origem da previsão" />
            <FilterCombo label="Status" value={previsaoStatus} onChange={setPrevisaoStatus} options={statusPrevisaoOptions} ariaLabel="Status da previsão" />
          </div>

          <ReportTable headers={['Data', 'Origem', 'Status', 'Tipo', 'Itens', 'Valor']} emptyText="Nenhuma previsão encontrada" rows={previsoes.length
                  ? previsoes.map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold">{formatDateBR(item.data)}</span>,
                          <span key="cell1">{origemLabels[item.origem]}</span>,
                          <span key="cell2">{statusLabels[item.status]}</span>,
                          <span key="cell3" className={`font-bold ${item.tipoMovimentacao === 'Entrada' ? 'text-primary' : 'text-error'}`}>
                                          {item.tipoMovimentacao}
                                        </span>,
                          <span key="cell4">{item.quantidadeItens}</span>,
                          <span key="cell5" className="font-bold">{formatCurrencyBRL(item.valorTotal)}</span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Inadimplência ───────────────────────────────────────────────────── */}
      {activeReport === 'inadimplencia' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Total vencido" value={formatCurrencyBRL(inadimplenciaResumo.valor)} tone="danger" />
            <MetricCard label="Títulos vencidos" value={inadimplenciaRows.length} tone={inadimplenciaRows.length ? 'danger' : 'success'} />
            <MetricCard label="Maior atraso" value={`${inadimplenciaResumo.maiorAtraso} dia(s)`} />
            <FilterCombo
              label="Tipo"
              value={inadimplenciaTipo}
              onChange={setInadimplenciaTipo}
              options={inadimplenciaTipoOptions}
              ariaLabel="Tipo de inadimplência"
            />
            <FilterCombo
              label="Responsável"
              value={responsavelId ? [responsavelId] : []}
              onChange={(v) => setResponsavelId(pickSingleSelection(responsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (inadimplência)"
            />
            <div className="md:col-span-3">
              <FilterInput
                label="Busca"
                value={inadimplenciaSearch}
                onChange={setInadimplenciaSearch}
                placeholder="Descrição, pessoa ou documento"
              />
            </div>
          </div>

          <ReportTable headers={['Tipo', 'Descrição', 'Pessoa', 'Vencimento', 'Dias em atraso', 'Faixa', 'Status', 'Valor']} emptyText="Nenhum título vencido no período" rows={inadimplenciaRows.length
                  ? inadimplenciaRows.map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold">{item.tipo}</span>,
                          <span key="cell1" className="font-bold">{item.descricao}</span>,
                          <span key="cell2" className="text-on-surface-variant">{item.pessoa}</span>,
                          <span key="cell3" className="text-error">{formatDateBR(item.vencimento)}</span>,
                          <span key="cell4">{item.dias}</span>,
                          <span key="cell5">{agingBucket(item.dias)}</span>,
                          <span key="cell6">{item.status}</span>,
                          <span key="cell7" className="font-bold text-error">{formatCurrencyBRL(item.valor)}</span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Faturas ─────────────────────────────────────────────────────────── */}
      {activeReport === 'faturas' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Faturas" value={faturasFiltradas.length} />
            <MetricCard label="Valor total" value={formatCurrencyBRL(faturasFiltradas.reduce((t, f) => t + f.valorTotal, 0))} />
            <FilterCombo label="Status" value={faturaStatus} onChange={setFaturaStatus} options={faturaStatusOptions} ariaLabel="Status da fatura" />
            <FilterCombo
              label="Cartão"
              value={faturaCartaoId ? [faturaCartaoId] : []}
              onChange={(v) => setFaturaCartaoId(pickSingleSelection(faturaCartaoId, v))}
              options={cartaoOptions}
              ariaLabel="Cartão da fatura"
            />
            <div className="md:col-span-4">
              <FilterInput label="Busca" value={faturaSearch} onChange={setFaturaSearch} placeholder="Cartão ou competência" />
            </div>
          </div>

          <ReportTable headers={['Cartão', 'Competência', 'Fechamento', 'Vencimento', 'Status', 'Itens', 'Valor']} emptyText="Nenhuma fatura encontrada" rows={faturasFiltradas.length
                  ? faturasFiltradas.map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold">{item.cartaoNome}</span>,
                          <span key="cell1">{item.competencia}</span>,
                          <span key="cell2">{formatDateBR(item.dataFechamento)}</span>,
                          <span key="cell3">{formatDateBR(item.dataVencimento)}</span>,
                          <span key="cell4">{item.statusNome}</span>,
                          <span key="cell5">{item.quantidadeItens}</span>,
                          <span key="cell6" className="font-bold">{formatCurrencyBRL(item.valorTotal)}</span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Cartões ─────────────────────────────────────────────────────────── */}
      {activeReport === 'cartoes' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <MetricCard label="Cartões ativos" value={cartoesAtivos.length} />
            <MetricCard label="Disponível total" value={formatCurrencyBRL(totalDisponivel)} tone="success" />
            <MetricCard label="Fatura do mês" value={formatCurrencyBRL(totalFaturaMes)} tone="warning" />
          </div>

          {cartoesAtivos.length === 0 ? (
            <PageState state="empty" title="Nenhum cartão ativo" subtitle="Cadastre um cartão de crédito para visualizar este relatório." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {cartoesAtivos.map((cartao) => {
                const fatura = faturasPorCartao.get(cartao.id);
                const limite = cartao.limiteEfetivo ?? cartao.limiteCredito ?? 0;
                const pct = limite > 0 ? Math.min((cartao.limiteComprometido / limite) * 100, 100) : 0;
                const statusColor =
                  fatura?.statusCodigo === 'PAGA'
                    ? 'text-primary'
                    : fatura?.statusCodigo === 'FECHADA'
                    ? 'text-error'
                    : 'text-tertiary';
                return (
                  <div key={cartao.id} className="rounded-2xl border border-on-surface/5 bg-surface-container p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-bold text-on-surface">{cartao.nome}</div>
                        <div className="text-xs text-on-surface-variant">{cartao.bandeira} · •••• {cartao.numeroFinal}</div>
                      </div>
                      {fatura ? (
                        <div className="text-right shrink-0">
                          <div className={`font-bold ${statusColor}`}>{formatCurrencyBRL(fatura.valorTotal)}</div>
                          <div className="text-xs text-on-surface-variant">{fatura.statusNome}</div>
                        </div>
                      ) : (
                        <div className="text-xs text-on-surface-variant">Sem fatura no mês</div>
                      )}
                    </div>

                    {limite > 0 ? (
                      <>
                        <div className="flex h-2 overflow-hidden rounded-full bg-on-surface/5">
                          <div
                            className={`h-full rounded-full transition-all ${pct > 85 ? 'bg-error' : pct > 60 ? 'bg-tertiary' : 'bg-primary'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-center">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Limite</div>
                            <div className="text-sm font-bold text-on-surface">{formatCurrencyBRL(limite)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Usado</div>
                            <div className="text-sm font-bold text-error">{formatCurrencyBRL(cartao.limiteComprometido)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Disponível</div>
                            <div className="text-sm font-bold text-primary">{formatCurrencyBRL(cartao.limiteDisponivel ?? 0)}</div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-on-surface-variant italic">Sem limite cadastrado</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ── Lançamentos (a pagar / a receber) ───────────────────────────────── */}
      {activeReport === 'lancamentos' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard
              label="Total a pagar"
              value={formatCurrencyBRL(data.contasPagarLancamentos?.summary?.valorTotal ?? 0)}
              tone="danger"
            />
            <MetricCard
              label="Total a receber"
              value={formatCurrencyBRL(data.contasReceberLancamentos?.summary?.valorTotal ?? 0)}
              tone="success"
            />
            <MetricCard label="Lançamentos" value={(data.contasPagarLancamentos?.totalItems ?? 0) + (data.contasReceberLancamentos?.totalItems ?? 0)} />
            <FilterCombo
              label="Tipo"
              value={lancamentosTipo}
              onChange={setLancamentosTipo}
              options={lancamentosTipoOptions}
              ariaLabel="Tipo de lançamento"
            />
            <FilterCombo
              label="Status"
              value={lancamentosStatus}
              onChange={setLancamentosStatus}
              options={lancamentosStatusOptions}
              ariaLabel="Status do lançamento"
            />
            <FilterCombo
              label="Responsável"
              value={lancamentosResponsavelId ? [lancamentosResponsavelId] : []}
              onChange={(v) => setLancamentosResponsavelId(pickSingleSelection(lancamentosResponsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (lançamentos)"
            />
            <div className="md:col-span-1">
              <FilterInput
                label="Busca"
                value={lancamentosSearch}
                onChange={setLancamentosSearch}
                placeholder="Descrição ou pessoa"
              />
            </div>
          </div>

          <ReportTable headers={['Tipo', 'Descrição', 'Parcela', 'Pessoa', 'Responsável', 'Emissão', 'Vencimento', 'Liquidação', 'Forma', 'Valor', 'Status']} emptyText="Nenhum lançamento encontrado no período" rows={lancamentosRows.length
                  ? lancamentosRows.map((item, rowIndex) => {
                      const statusClass = item.statusCodigo === 'LIQUIDADA'
                          ? 'text-primary'
                          : item.statusCodigo === 'VENCIDA'
                              ? 'text-error'
                              : item.statusCodigo === 'CANCELADA'
                                  ? 'text-on-surface-variant'
                                  : item.statusCodigo === 'PARCIAL'
                                      ? 'text-tertiary'
                                      : 'text-on-surface';
                      return (({
                          id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                              <span key="cell0" className={`font-bold text-xs ${item.tipo === 'Pagar' ? 'text-error' : 'text-primary'}`}>{item.tipo}</span>,
                              <span key="cell1" className="font-bold">{item.descricao}</span>,
                              <span key="cell2" className="text-on-surface-variant text-sm">{item.parcela}</span>,
                              <span key="cell3" className="text-on-surface-variant">{item.pessoa ?? '-'}</span>,
                              <span key="cell4" className="text-on-surface-variant">{item.responsavelNome ?? '-'}</span>,
                              <span key="cell5">{formatDateBR(item.dataEmissao)}</span>,
                              <span key="cell6">{formatDateBR(item.dataVencimento)}</span>,
                              <span key="cell7">{item.dataLiquidacao ? formatDateBR(item.dataLiquidacao) : '-'}</span>,
                              <span key="cell8" className="text-on-surface-variant">{item.formaPagamentoNome}</span>,
                              <span key="cell9" className={`font-bold ${item.tipo === 'Pagar' ? 'text-error' : 'text-primary'}`}>
                                            {formatCurrencyBRL(item.valorLiquido)}
                                          </span>,
                              <span key="cell10" className={`font-bold ${statusClass}`}>{item.statusNome}</span>
                          ]
                      }));
                  })
                  : null}/>
        </div>
      ) : null}

      {/* ── Recorrências ────────────────────────────────────────────────────── */}
      {activeReport === 'recorrencias' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Recorrências" value={recorrenciasFiltradas.length} />
            <MetricCard
              label="Despesas mensais"
              value={formatCurrencyBRL(somaRecorrencias(recorrenciasFiltradas, 'ContaPagar'))}
              hint={`Receitas: ${formatCurrencyBRL(somaRecorrencias(recorrenciasFiltradas, 'ContaReceber'))}`}
            />
            <FilterCombo label="Tipo" value={recorrenciaTipo} onChange={setRecorrenciaTipo} options={recorrenciaTipoOptions} ariaLabel="Tipo de recorrência" />
            <FilterCombo label="Situação" value={recorrenciaAtiva} onChange={setRecorrenciaAtiva} options={ativoOptions} ariaLabel="Situação da recorrência" />
            <FilterCombo
              label="Responsável"
              value={responsavelId ? [responsavelId] : []}
              onChange={(v) => setResponsavelId(pickSingleSelection(responsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (recorrências)"
            />
            <div className="md:col-span-3">
              <FilterInput label="Busca" value={recorrenciaSearch} onChange={setRecorrenciaSearch} placeholder="Descrição, pessoa ou responsável" />
            </div>
          </div>

          <ReportTable headers={['Tipo', 'Descrição', 'Pessoa', 'Responsável', 'Valor', 'Início', 'Fim', 'Dia', 'Situação']} emptyText="Nenhuma recorrência encontrada" rows={recorrenciasFiltradas.length
                  ? recorrenciasFiltradas.map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold">{getRecorrenciaTipoLabel(item.contaOrigemTipo)}</span>,
                          <span key="cell1" className="font-bold">{item.descricao}</span>,
                          <span key="cell2" className="text-on-surface-variant">{item.pessoaNome}</span>,
                          <span key="cell3" className="text-on-surface-variant">{item.pessoaSecundariaNome ?? '-'}</span>,
                          <span key="cell4" className="font-bold">{formatCurrencyBRL(item.valorLiquido)}</span>,
                          <span key="cell5">{formatDateBR(item.dataInicio)}</span>,
                          <span key="cell6">{item.dataFim ? formatDateBR(item.dataFim) : '-'}</span>,
                          <span key="cell7">{item.diaOrdemMensal}</span>,
                          <span key="cell8" className={`font-bold ${item.ativa ? 'text-primary' : 'text-on-surface-variant'}`}>{item.ativa ? 'Ativa' : 'Pausada'}</span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Compras planejadas ──────────────────────────────────────────────── */}
      {activeReport === 'compras' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Compras" value={data.compras?.totalItems ?? 0} />
            <MetricCard
              label="Total estimado"
              value={formatCurrencyBRL(data.compras?.summary?.valorTotalEstimado ?? compras.reduce((total, item) => total + item.valorEstimado, 0))}
              tone="warning"
            />
            <FilterCombo label="Status" value={compraStatus} onChange={setCompraStatus} options={compraStatusOptions} ariaLabel="Status da compra planejada" />
            <FilterCombo
              label="Prioridade"
              value={compraPrioridade}
              onChange={setCompraPrioridade}
              options={compraPrioridadeOptions}
              ariaLabel="Prioridade da compra planejada"
            />
            <FilterCombo
              label="Responsável"
              value={responsavelId ? [responsavelId] : []}
              onChange={(v) => setResponsavelId(pickSingleSelection(responsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (compras planejadas)"
            />
            <div className="md:col-span-3">
              <FilterInput label="Busca" value={compraSearch} onChange={setCompraSearch} placeholder="Título, conta, responsável ou link" />
            </div>
          </div>

          <ReportTable headers={['Título', 'Responsável', 'Conta gerencial', 'Prioridade', 'Status', 'Data desejada', 'Parcelas', 'Valor', 'Link']} emptyText="Nenhuma compra planejada encontrada" rows={compras.length
                  ? compras.map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold">{item.titulo}</span>,
                          <span key="cell1" className="text-on-surface-variant">{item.pagadorNome}</span>,
                          <span key="cell2" className="text-on-surface-variant">{item.contaGerencialDescricao}</span>,
                          <span key="cell3">{item.prioridade === 'Media' ? 'Média' : item.prioridade}</span>,
                          <span key="cell4">{item.status}</span>,
                          <span key="cell5">{item.dataDesejada ? formatDateBR(item.dataDesejada) : '-'}</span>,
                          <span key="cell6">{item.parcelavel ? `${item.quantidadeParcelasDesejada ?? 1}x` : 'Única'}</span>,
                          <span key="cell7" className="font-bold">{formatCurrencyBRL(item.valorEstimado)}</span>,
                          <span key="cell8" className="max-w-[220px] truncate text-on-surface-variant">{item.link ?? '-'}</span>
                      ]
                  })))
                  : null}/>
        </div>
      ) : null}

      {/* ── Comparativo mensal (inclui balanço) ─────────────────────────────── */}
      {activeReport === 'comparativo' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard
              label="Receitas (mês atual)"
              value={formatCurrencyBRL(data.comparativo?.itens.at(-1)?.receitas ?? 0)}
              tone="success"
            />
            <MetricCard
              label="Despesas (mês atual)"
              value={formatCurrencyBRL(data.comparativo?.itens.at(-1)?.despesas ?? 0)}
              tone="danger"
            />
            <MetricCard
              label="Saldo (mês atual)"
              value={formatCurrencyBRL(data.comparativo?.itens.at(-1)?.saldo ?? 0)}
              tone={(data.comparativo?.itens.at(-1)?.saldo ?? 0) >= 0 ? 'neutral' : 'danger'}
            />
            <div className="space-y-2">
              <label className="px-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Período</label>
              <ComboBox value={comparativoMeses} onChange={setComparativoMeses} options={comparativoMesesOptions} aria-label="Quantidade de meses do comparativo" />
            </div>
          </div>

          {(data.comparativo?.itens.length ?? 0) === 0 ? (
            <PageState state="empty" title="Sem dados comparativos" subtitle="Registre lançamentos para visualizar o comparativo mensal." />
          ) : (
            <>
              {/* Gráfico: Receitas vs Despesas */}
              <div className="rounded-2xl border border-on-surface/5 bg-surface-container-low p-5 space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Receitas vs Despesas</p>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={data.comparativo?.itens} margin={{ top: 4, right: 8, left: 8, bottom: 4 }} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="competenciaLabel" tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.5)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.5)' }} tickFormatter={(v: number) => `R$${(v / 1000).toFixed(0)}k`} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1a1f26', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }}
                      labelStyle={{ color: 'rgba(255,255,255,0.8)', fontWeight: 'bold' }}
                      formatter={(value) => formatCurrencyBRL(value as number)}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                    <Bar dataKey="receitas" name="Receitas" fill="#2bf58e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="despesas" name="Despesas" fill="#f0857f" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Tabela comparativa completa */}
              <ReportTable headers={['Mês', 'Receitas', 'Var. rec.', 'Despesas', 'Var. desp.', 'Saldo']} emptyText="" rows={(data.comparativo?.itens ?? []).map((item, rowIndex) => (({
                      id: String(rowIndex), className: "hover:bg-primary/5", cells: [
                          <span key="cell0" className="font-bold text-on-surface">{item.competenciaLabel}</span>,
                          <span key="cell1" className="text-primary font-bold">{formatCurrencyBRL(item.receitas)}</span>,
                          <span key="cell2" className="text-xs">
                                                  {item.variacaoReceitas !== null ? (<span className={item.variacaoReceitas >= 0 ? 'text-primary' : 'text-error'}>
                                                      {item.variacaoReceitas >= 0 ? '+' : ''}{item.variacaoReceitas.toFixed(1)}%
                                                    </span>) : '—'}
                                                </span>,
                          <span key="cell3" className="text-error font-bold">{formatCurrencyBRL(item.despesas)}</span>,
                          <span key="cell4" className="text-xs">
                                                  {item.variacaoDespesas !== null ? (<span className={item.variacaoDespesas <= 0 ? 'text-primary' : 'text-error'}>
                                                      {item.variacaoDespesas >= 0 ? '+' : ''}{item.variacaoDespesas.toFixed(1)}%
                                                    </span>) : '—'}
                                                </span>,
                          <span key="cell5" className={`font-extrabold ${item.saldo >= 0 ? 'text-primary' : 'text-error'}`}>
                                                  {formatCurrencyBRL(item.saldo)}
                                                </span>
                      ]
                  })))}/>

              {/* Gráfico: Receitas / Despesas / Saldo */}
              <div className="rounded-2xl border border-on-surface/5 bg-surface-container-low p-5 space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Balanço mensal — Receitas, Despesas e Saldo</p>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={(data.comparativo?.itens ?? []).map((item) => ({
                      mes: item.competenciaLabel,
                      Receitas: item.receitas,
                      Despesas: item.despesas,
                      Saldo: item.saldo
                    }))}
                    margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="mes" tick={{ fill: 'var(--color-on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatCurrencyBRL(v)} tick={{ fill: 'var(--color-on-surface-variant)', fontSize: 10 }} axisLine={false} tickLine={false} width={90} />
                    <Tooltip formatter={(v) => formatCurrencyBRL(Number(v))} contentStyle={{ background: '#1a1f2c', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Receitas" fill="#2bf58e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Despesas" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Saldo" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* ── DRE Doméstica ───────────────────────────────────────────────────── */}
      {activeReport === 'dre' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Receitas" value={formatCurrencyBRL(data.contasGerenciais?.totalReceitas ?? 0)} tone="success" />
            <MetricCard label="Despesas" value={formatCurrencyBRL(data.contasGerenciais?.totalDespesas ?? 0)} tone="danger" />
            <MetricCard
              label="Resultado"
              value={formatCurrencyBRL(data.contasGerenciais?.saldo ?? 0)}
              tone={(data.contasGerenciais?.saldo ?? 0) >= 0 ? 'success' : 'danger'}
            />
            <FilterCombo
              label="Responsável"
              value={responsavelId ? [responsavelId] : []}
              onChange={(v) => setResponsavelId(pickSingleSelection(responsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (DRE)"
            />
          </div>

          <div className="space-y-1 rounded-2xl border border-on-surface/5 bg-surface-container-low overflow-hidden">
            <div className="bg-surface-container px-6 py-3">
              <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#2bf58e' }}>Receitas</span>
            </div>
            {(data.contasGerenciais?.itens.filter((i) => i.tipo === 'Receita') ?? []).map((item) => (
              <div key={item.contaGerencialId} className="flex items-center justify-between px-6 py-3 hover:bg-primary/5">
                <span className="text-sm text-on-surface">
                  {item.codigo ? `${item.codigo} · ` : ''}{item.descricao}
                </span>
                <span className="font-bold text-primary">{formatCurrencyBRL(item.valorTotal)}</span>
              </div>
            ))}
            {(data.contasGerenciais?.itens.filter((i) => i.tipo === 'Receita') ?? []).length === 0 && (
              <p className="px-6 py-3 text-sm text-on-surface-variant italic">Nenhuma receita no período.</p>
            )}
            <div className="flex items-center justify-between border-t border-on-surface/10 bg-surface-container px-6 py-3">
              <span className="text-sm font-bold text-on-surface">Total Receitas</span>
              <span className="font-headline text-lg font-extrabold text-primary">{formatCurrencyBRL(data.contasGerenciais?.totalReceitas ?? 0)}</span>
            </div>

            <div className="bg-surface-container px-6 py-3 mt-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-error">Despesas</span>
            </div>
            {(data.contasGerenciais?.itens.filter((i) => i.tipo === 'Despesa') ?? []).map((item) => (
              <div key={item.contaGerencialId} className="flex items-center justify-between px-6 py-3 hover:bg-primary/5">
                <span className="text-sm text-on-surface">
                  {item.codigo ? `${item.codigo} · ` : ''}{item.descricao}
                </span>
                <span className="font-bold text-error">{formatCurrencyBRL(item.valorTotal)}</span>
              </div>
            ))}
            {(data.contasGerenciais?.itens.filter((i) => i.tipo === 'Despesa') ?? []).length === 0 && (
              <p className="px-6 py-3 text-sm text-on-surface-variant italic">Nenhuma despesa no período.</p>
            )}
            <div className="flex items-center justify-between border-t border-on-surface/10 bg-surface-container px-6 py-3">
              <span className="text-sm font-bold text-on-surface">Total Despesas</span>
              <span className="font-headline text-lg font-extrabold text-error">{formatCurrencyBRL(data.contasGerenciais?.totalDespesas ?? 0)}</span>
            </div>

            <div className="flex items-center justify-between border-t-2 border-primary/30 px-6 py-4">
              <span className="font-headline text-base font-black uppercase tracking-widest text-on-surface">Resultado do Período</span>
              <span className={`font-headline text-2xl font-black ${(data.contasGerenciais?.saldo ?? 0) >= 0 ? 'text-primary' : 'text-error'}`}>
                {formatCurrencyBRL(data.contasGerenciais?.saldo ?? 0)}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── Alertas inteligentes ────────────────────────────────────────────── */}
      {activeReport === 'alertas' ? (
        <div className="space-y-4">
          {alertas.length === 0 ? (
            <PageState state="empty" title="Nenhum alerta no momento" subtitle="Todos os indicadores estão dentro dos parâmetros normais." />
          ) : (
            alertas.map((alerta) => <AlertCard key={alerta.id} alerta={alerta} />)
          )}
        </div>
      ) : null}

      {/* ── Análises ────────────────────────────────────────────────────────── */}
      {activeReport === 'analises' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard label="Total receitas" value={formatCurrencyBRL(data.contasGerenciais?.totalReceitas ?? 0)} tone="success" />
            <MetricCard label="Total despesas" value={formatCurrencyBRL(data.contasGerenciais?.totalDespesas ?? 0)} tone="danger" />
            <MetricCard
              label="Resultado"
              value={formatCurrencyBRL(data.contasGerenciais?.saldo ?? 0)}
              tone={(data.contasGerenciais?.saldo ?? 0) >= 0 ? 'success' : 'danger'}
            />
            <FilterCombo label="Tipo" value={contaTipo} onChange={setContaTipo} options={contaTipoOptions} ariaLabel="Tipo de conta gerencial" />
            <FilterCombo
              label="Responsável"
              value={responsavelId ? [responsavelId] : []}
              onChange={(v) => setResponsavelId(pickSingleSelection(responsavelId, v))}
              options={responsavelOptions}
              ariaLabel="Responsável (análises)"
            />
          </div>

          <div className="rounded-3xl border border-on-surface/5 bg-surface-container-low p-6 space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Despesas por categoria</p>
            {contasGerenciais.filter((c) => c.tipo === 'Despesa').length === 0 ? (
              <PageState state="empty" title="Sem despesas no período" subtitle="Nenhuma despesa foi lançada neste mês." />
            ) : (
              <div className="space-y-3">
                {contasGerenciais
                  .filter((c) => c.tipo === 'Despesa')
                  .sort((a, b) => b.valorTotal - a.valorTotal)
                  .map((item) => {
                    const pct = data.contasGerenciais?.totalDespesas
                      ? (item.valorTotal / data.contasGerenciais.totalDespesas) * 100
                      : 0;
                    return (
                      <div key={item.contaGerencialId}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold text-on-surface">{item.descricao}</span>
                          <div className="text-right">
                            <span className="text-sm font-bold text-error">{formatCurrencyBRL(item.valorTotal)}</span>
                            <span className="ml-2 text-xs text-on-surface-variant">{pct.toFixed(1)}%</span>
                          </div>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-on-surface/5">
                          <div className="h-full bg-error/70" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-on-surface/5 bg-surface-container-low p-6 space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Receitas vs Despesas — gráfico</p>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={[
                  { name: 'Receitas', valor: data.contasGerenciais?.totalReceitas ?? 0 },
                  { name: 'Despesas', valor: data.contasGerenciais?.totalDespesas ?? 0 }
                ]}
                margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" tick={{ fill: 'var(--color-on-surface-variant)', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrencyBRL(v)} tick={{ fill: 'var(--color-on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} width={90} />
                <Tooltip formatter={(v) => formatCurrencyBRL(Number(v))} contentStyle={{ background: '#1a1f2c', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }} />
                <Bar dataKey="valor" radius={[6, 6, 0, 0]} fill="#2bf58e" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MetricInline({
  label,
  value,
  tone = 'neutral'
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'success' | 'danger' | 'warning';
}) {
  const toneClass = {
    neutral: 'text-on-surface',
    success: 'text-primary',
    danger: 'text-error',
    warning: 'text-tertiary'
  }[tone];

  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">{label}</div>
      <div className={`font-headline text-lg font-extrabold ${toneClass}`}>{value}</div>
    </div>
  );
}
