import { AppDataTable } from '../../../components/data/AppDataTable';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import { formCompactFieldClass } from '../../../components/forms/FormPrimitives';
import { DateInput } from '../../../components/forms/DateInput';
import { PageState } from '../../../components/states/PageState';
import { orcamentosApi } from '../../../services/http/orcamentos-api';
import { CurrencyInput } from '../../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../../shared/currency';
import { downloadRichExport, type RichColumn } from '../../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../../shared/export/printReport';
import { openMobilePrintReport } from '../../../shared/export/printReportMobile';
import { prefersCompactReport } from '../../../shared/export/prefersCompactReport';
import { STYLE } from '../../../shared/export/workbook';
import type { OrcamentoCompetencia, OrcamentoItem } from '../../../types/orcamento';

function getCurrentCompetencia() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatCompetencia(value: string) {
  const [year, month] = value.split('-').map(Number);
  if (!year || !month) {
    return value;
  }

  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}

// Verde abaixo de 80%, âmbar entre 80% e 100%, vermelho acima de 100% (sem azul — regra do projeto).
function getProgressColor(percentual: number) {
  if (percentual > 100) {
    return 'bg-error';
  }

  if (percentual >= 80) {
    return 'bg-warning';
  }

  return 'bg-primary';
}

function getProgressTextColor(percentual: number) {
  if (percentual > 100) {
    return 'text-error';
  }

  if (percentual >= 80) {
    return 'text-warning';
  }

  return 'text-primary';
}

type OrcamentoRowProps = {
  item: OrcamentoItem;
  saving: boolean;
  onSalvarMeta: (item: OrcamentoItem, valorMeta: number | null) => Promise<void>;
};

function OrcamentoRow({ item, saving, onSalvarMeta }: OrcamentoRowProps) {
  const [draftMeta, setDraftMeta] = useState<number | null>(item.valorMeta);

  useEffect(() => {
    setDraftMeta(item.valorMeta);
  }, [item.valorMeta]);

  const percentual = item.percentualConsumido ?? 0;
  const progresso = item.valorMeta ? Math.min(percentual, 100) : 0;
  const metaCalculada = !item.aceitaLancamentos;

  return (
    <div className="bg-surface-container border border-on-surface/5 rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-on-surface truncate">
            {item.contaGerencialCodigo ? `${item.contaGerencialCodigo} · ` : ''}
            {item.contaGerencialDescricao}
          </p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Realizado: <span className="font-semibold text-on-surface">{formatCurrencyBRL(item.valorRealizado)}</span>
            {item.valorMeta !== null && (
              <>
                {' '}de <span className="font-semibold text-on-surface">{formatCurrencyBRL(item.valorMeta)}</span>
              </>
            )}
          </p>
          {metaCalculada && (
            <p className="text-xs text-on-surface-variant mt-1 italic">
              Conta estrutural: meta calculada automaticamente pela soma das contas filhas.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {item.estourado && (
            <span className="flex items-center gap-1 text-error text-xs font-bold uppercase tracking-wider">
              <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
              Estourou
            </span>
          )}
          <CurrencyInput
            aria-label={`Meta de ${item.contaGerencialDescricao}`}
            value={draftMeta}
            onChange={setDraftMeta}
            disabled={saving || metaCalculada}
            placeholder={metaCalculada ? 'Calculada automaticamente' : 'R$ 0,00'}
            className={`${formCompactFieldClass} !min-h-0 !bg-surface-container-high h-11 w-36 min-w-[120px] flex-1 sm:flex-none text-sm`}
          />
          <button
            type="button"
            onClick={() => void onSalvarMeta(item, draftMeta)}
            disabled={saving || metaCalculada || draftMeta === item.valorMeta}
            className="bg-primary/15 text-primary border border-primary/30 rounded-xl px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-all hover:bg-primary/25 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Salvar
          </button>
        </div>
      </div>

      {item.valorMeta !== null ? (
        <div className="flex items-center gap-3">
          <div
            className="flex-1 h-2 rounded-full bg-surface-container-low overflow-hidden"
            role="progressbar"
            aria-valuenow={Math.round(percentual)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Consumo do orçamento de ${item.contaGerencialDescricao}`}
          >
            <div
              className={`h-full rounded-full transition-all ${getProgressColor(percentual)}`}
              style={{ width: `${progresso}%` }}
            />
          </div>
          <span className={`text-xs font-bold w-14 text-right ${getProgressTextColor(percentual)}`}>
            {percentual.toFixed(0)}%
          </span>
        </div>
      ) : (
        <p className="text-xs text-on-surface-variant italic">Sem meta definida para esta competência.</p>
      )}
    </div>
  );
}

function getLastNMonths(n: number, base: string): string[] {
  const [year, month] = base.split('-').map(Number);
  const result: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    result.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return result;
}

function MultiPeriodoView({ competencias }: { competencias: string[] }) {
  const queries = useQueries({
    queries: competencias.map((comp) => ({
      queryKey: ['orcamento', 'competencia', comp],
      queryFn: () => orcamentosApi.obterPorCompetencia(comp),
      staleTime: 30_000
    }))
  });

  // Sem filtrar: a posição precisa continuar alinhada a `competencias`; mês que falhou fica `undefined` (BUG-47).
  const datasets = useMemo<(OrcamentoCompetencia | undefined)[]>(() => queries.map((q) => q.data), [queries]);
  const failedMonths = queries.filter((q) => q.isError).length;

  const allCategories = useMemo(() => {
    const map = new Map<string, string>();
    datasets.forEach((d) =>
      d?.itens.forEach((item) => {
        if (!map.has(item.contaGerencialId)) map.set(item.contaGerencialId, item.contaGerencialDescricao);
      })
    );
    return [...map.entries()].map(([id, desc]) => ({ id, desc }));
  }, [datasets]);

  const loading = queries.some((q) => q.isPending);

  if (loading) return <PageState state="loading" title="Carregando comparativo" />;
  if (allCategories.length === 0) return <PageState state="empty" title="Sem dados no período" subtitle="Ajuste o mês de referência." />;

  const rows = allCategories.map(({ id, desc }) => {
    const values = datasets
      .filter((d): d is OrcamentoCompetencia => !!d)
      .map(d => d.itens.find(i => i.contaGerencialId === id)?.valorRealizado ?? 0);
    return {
      id, desc,
      months: competencias.map((_, index) => {
        const dataset = datasets[index];
        if (!dataset) return { value: null, overBudget: false };
        const item = dataset.itens.find(i => i.contaGerencialId === id);
        return { value: item?.valorRealizado ?? 0, overBudget: !!item?.valorMeta && (item.valorRealizado / item.valorMeta) > 1 };
      }),
      average: values.reduce((sum, value) => sum + value, 0) / (values.length || 1),
      maximum: values.length ? Math.max(...values) : 0
    };
  });
  return <>
  {failedMonths > 0 ? (
    <p role="status" className="mb-3 text-xs text-on-surface-variant">
      {failedMonths === 1 ? '1 mês não pôde ser carregado' : `${failedMonths} meses não puderam ser carregados`} (—); média e máximo consideram só os meses carregados.
    </p>
  ) : null}
  <AppDataTable
    ariaLabel="Comparativo de orçamento"
    rowKey="id"
    dataSource={rows}
    columns={[
      { key: 'categoria', title: 'Categoria', mobileRole: 'title', sorter: false, render: (_value, row) => <span className="font-semibold">{row.desc}</span> },
      ...competencias.map((competencia, index) => ({
        key: competencia, title: new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' }).format(new Date(Number(competencia.split('-')[0]), Number(competencia.split('-')[1]) - 1, 1)),
        layout: 'money' as const, align: 'right' as const, sorter: false,
        render: (_value: unknown, row: typeof rows[number]) => {
          const month = row.months[index];
          if (month.value === null) return <span className="text-on-surface-variant" title="Falha ao carregar este mês">—</span>;
          return <span className={month.overBudget ? 'text-error font-bold' : 'text-on-surface'}>{formatCurrencyBRL(month.value)}</span>;
        }
      })),
      { key: 'average', title: 'Média', layout: 'money', align: 'right', sorter: false, render: (_value, row) => <span className="font-bold text-primary">{formatCurrencyBRL(row.average)}</span> },
      { key: 'maximum', title: 'Máx', layout: 'money', align: 'right', sorter: false, render: (_value, row) => <span className="font-bold text-on-surface-variant">{formatCurrencyBRL(row.maximum)}</span> }
    ]}
  />
  </>;
}

export function OrcamentoPage() {
  const queryClient = useQueryClient();
  const [competencia, setCompetencia] = useState<string>(getCurrentCompetencia());
  const [savingContaId, setSavingContaId] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [multiPeriodo, setMultiPeriodo] = useState(false);

  const { data: orcamento, isLoading, error } = useQuery({
    queryKey: ['orcamento', 'competencia', competencia],
    queryFn: () => orcamentosApi.obterPorCompetencia(competencia),
    staleTime: 30_000,
    placeholderData: (prev) => prev
  });

  const errorMessage = actionError ?? (error instanceof Error ? error.message : error ? 'Falha ao carregar orçamento.' : undefined);

  async function handleSalvarMeta(item: OrcamentoItem, valorMeta: number | null) {
    setSavingContaId(item.contaGerencialId);
    setActionError(undefined);

    try {
      if (valorMeta && valorMeta > 0) {
        await orcamentosApi.upsertMeta({
          contaGerencialId: item.contaGerencialId,
          competencia,
          valorMeta
        });
      } else if (item.metaId) {
        await orcamentosApi.removerMeta(item.metaId);
      }

      await queryClient.invalidateQueries({ queryKey: ['orcamento', 'competencia', competencia] });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Falha ao salvar meta.');
    } finally {
      setSavingContaId(undefined);
    }
  }

  const richExportColumns: RichColumn<OrcamentoItem>[] = [
    { header: 'Código', value: (r) => r.contaGerencialCodigo ?? '', cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Categoria', value: (r) => r.contaGerencialDescricao, cellStyle: STYLE.DATA_TEXT, width: 42 },
    { header: 'Meta (R$)', value: (r) => r.valorMeta ?? 0, cellStyle: STYLE.DATA_CURRENCY, totalValue: (rows) => rows.reduce((s, r) => s + (r.valorMeta ?? 0), 0), width: 16 },
    { header: 'Realizado (R$)', value: (r) => r.valorRealizado, cellStyle: STYLE.DATA_CURRENCY, totalValue: (rows) => rows.reduce((s, r) => s + r.valorRealizado, 0), width: 16 },
    { header: 'Consumo (%)', value: (r) => r.percentualConsumido != null ? `${r.percentualConsumido.toFixed(1)}%` : '—', cellStyle: STYLE.DATA_TEXT, width: 14 },
    { header: 'Estourou', value: (r) => r.estourado ? 'Sim' : 'Não', cellStyle: STYLE.DATA_TEXT, width: 10 },
  ];

  const printColumns: PrintColumn<OrcamentoItem>[] = [
    { header: 'Categoria', value: (r) => (r.contaGerencialCodigo ? `${r.contaGerencialCodigo} · ` : '') + r.contaGerencialDescricao },
    { header: 'Meta (R$)', value: (r) => r.valorMeta != null ? formatCurrencyBRL(r.valorMeta) : '—', align: 'right', totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + (r.valorMeta ?? 0), 0)) },
    { header: 'Realizado (R$)', value: (r) => formatCurrencyBRL(r.valorRealizado), align: 'right', totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + r.valorRealizado, 0)) },
    { header: 'Consumo (%)', value: (r) => r.percentualConsumido != null ? `${r.percentualConsumido.toFixed(1)}%` : '—', align: 'right' },
  ];

  function handleXlsxExport() {
    const itens = orcamento?.itens ?? [];
    downloadRichExport({
      title: `Orçamento — ${competencia}`,
      filename: `orcamento-${competencia}`,
      sheetName: 'Orçamento',
      filters: [['Competência:', competencia]],
      columns: richExportColumns,
      rows: itens,
      showTotals: true,
    });
  }

  function handlePdfExport() {
    const itens = orcamento?.itens ?? [];
    openPrintReport({
      title: `Orçamento — ${competencia}`,
      filters: [['Competência:', competencia]],
      summary: [
        { label: 'Total orçado', value: formatCurrencyBRL(orcamento?.totalMeta ?? 0), type: 'neutral' },
        { label: 'Total realizado', value: formatCurrencyBRL(orcamento?.totalRealizado ?? 0), type: (orcamento?.totalRealizado ?? 0) > (orcamento?.totalMeta ?? 0) ? 'neg' : 'neutral' },
      ],
      columns: printColumns,
      rows: itens,
      showTotals: true,
    });
  }

  function handleMobileExport() {
    const itens = orcamento?.itens ?? [];
    openMobilePrintReport({
      title: `Orçamento — ${competencia}`,
      filters: [['Competência:', competencia]],
      rows: itens,
      dateValue: () => competencia + '-01',
      descriptionValue: (r) => r.contaGerencialDescricao,
      subtitleValue: (r) => r.contaGerencialCodigo ?? '',
      signedValue: (r) => -(r.valorRealizado),
    });
  }

  if (isLoading && !orcamento) {
    return <PageState state="loading" title="Carregando orçamento" />;
  }

  const totalPercentual = orcamento?.percentualConsumido ?? 0;
  const saldoDisponivel = (orcamento?.totalMeta ?? 0) - (orcamento?.totalRealizado ?? 0);

  const multiCompetencias = getLastNMonths(6, competencia);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <p className="text-sm text-on-surface-variant">
          {multiPeriodo
            ? `Comparativo dos últimos 6 meses até ${formatCompetencia(competencia)}.`
            : `Metas por categoria de despesa em ${formatCompetencia(competencia)}.`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {orcamento && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleXlsxExport}
                className="inline-flex items-center gap-1.5 rounded-xl border border-on-surface/10 bg-surface-container px-3 py-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant hover:border-primary/20 hover:text-primary transition-colors"
                aria-label="Exportar XLSX"
              >
                XLSX
              </button>
              <button
                type="button"
                onClick={() => prefersCompactReport() ? handleMobileExport() : handlePdfExport()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-on-surface/10 bg-surface-container px-3 py-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant hover:border-primary/20 hover:text-primary transition-colors"
                aria-label="Exportar PDF"
              >
                PDF
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setMultiPeriodo((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              multiPeriodo
                ? 'border-primary/30 bg-primary/15 text-primary'
                : 'border-on-surface/10 bg-surface-container text-on-surface-variant hover:text-primary hover:border-primary/20'
            }`}
          >
            <span className="material-symbols-outlined text-sm">calendar_view_month</span>
            {multiPeriodo ? 'Comparativo 6m' : 'Ver comparativo'}
          </button>
          <DateInput
            compact
            mode="month"
            ariaLabel="Competência do orçamento"
            value={competencia}
            onChange={(value) => setCompetencia(value || getCurrentCompetencia())}
            className="max-w-[220px]"
          />
        </div>
      </div>

      {errorMessage && (
        <div className="bg-error-container/20 border border-error/20 p-4 rounded-2xl flex items-center gap-3 text-error animate-in fade-in slide-in-from-top-2">
          <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
          <span className="text-sm font-medium">{errorMessage}</span>
        </div>
      )}

      {orcamento && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-card border border-on-surface/5 bg-surface-container-low transition-colors hover:border-on-surface/10 p-5">
            <p className="text-xs text-on-surface-variant uppercase tracking-widest font-medium">Total orçado</p>
            <p className="text-2xl font-headline font-extrabold text-on-surface mt-1">
              {formatCurrencyBRL(orcamento.totalMeta)}
            </p>
          </div>
          <div className="rounded-card border border-on-surface/5 bg-surface-container-low transition-colors hover:border-on-surface/10 p-5">
            <p className="text-xs text-on-surface-variant uppercase tracking-widest font-medium">Total realizado</p>
            <p className={`text-2xl font-headline font-extrabold mt-1 ${getProgressTextColor(totalPercentual)}`}>
              {formatCurrencyBRL(orcamento.totalRealizado)}
            </p>
            {orcamento.percentualConsumido !== null && (
              <p className="text-xs text-on-surface-variant mt-1">
                {orcamento.percentualConsumido.toFixed(1)}% do orçamento consumido
              </p>
            )}
          </div>
          <div className="rounded-card border border-on-surface/5 bg-surface-container-low transition-colors hover:border-on-surface/10 p-5">
            <p className="text-xs text-on-surface-variant uppercase tracking-widest font-medium">Saldo disponível</p>
            <p className={`text-2xl font-headline font-extrabold mt-1 ${saldoDisponivel < 0 ? 'text-error' : 'text-primary'}`}>
              {formatCurrencyBRL(saldoDisponivel)}
            </p>
          </div>
        </div>
      )}

      {orcamento && orcamento.itens.length === 0 && (
        <PageState
          state="empty"
          title="Nenhuma conta gerencial de despesa"
          subtitle="Cadastre contas gerenciais de despesa para definir metas de orçamento."
        />
      )}

      {multiPeriodo ? (
        <MultiPeriodoView competencias={multiCompetencias} />
      ) : (
        <div className="space-y-3">
          {[...(orcamento?.itens ?? [])].sort((a, b) => (a.contaGerencialCodigo ?? '').localeCompare(b.contaGerencialCodigo ?? '', 'pt-BR', { numeric: true })).map((item) => (
            <OrcamentoRow
              key={item.contaGerencialId}
              item={item}
              saving={savingContaId === item.contaGerencialId}
              onSalvarMeta={handleSalvarMeta}
            />
          ))}
        </div>
      )}
    </div>
  );
}
