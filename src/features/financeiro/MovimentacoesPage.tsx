import { useCallback, useMemo, useState } from 'react';
import { usePessoasOptions, useContasBancariasOptions } from '../../hooks/useCadastroOptions';
import { toTableSort } from '../../components/data/table-sort';
import { usePersistedFilters } from '../../hooks/usePersistedFilters';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CreditCardOutlined,
  DollarCircleOutlined,
  FileTextOutlined,
  SearchOutlined,
  WalletOutlined,
  FilterOutlined,
  TeamOutlined,
  UserOutlined
} from '@ant-design/icons';
import { DateInput } from '../../components/forms/DateInput';
import type { MovimentacaoFilters, MovimentacaoResumo, TipoMovimentacao } from '../../types/financeiro';
import type { MovimentacaoResumoContaBancariaResponse } from '../../types/generated/api';
import { AppDataTable } from '../../components/data/AppDataTable';
import { ExportButton } from '../../components/data/ExportButton';
import { StatusBadge, type StatusTone } from '../../components/data/StatusBadge';
import {
  FilterCard,
  FilterField,
  FilterInputWrapper,
  filterInputClass,
  ListPageShell,
  MultiSelectFilter,
  SelectFilter,
  SummaryCard
} from '../../components/layout';
import { financeiroApi } from '../../services/http/financeiro-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { currentMonthIso, formatDateBR, monthRange } from '../../shared/date';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { openMobilePrintReport } from '../../shared/export/printReportMobile';
import { STYLE } from '../../shared/export/workbook';
import { prefersCompactReport } from '../../shared/export/prefersCompactReport';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';
import { useNavigate } from 'react-router-dom';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { formatShortDay } from '../../components/data/mobile-day-groups';

const tipoOptions: Array<{ label: string; value: TipoMovimentacao | '' }> = [
  { label: 'Todos os tipos', value: '' },
  { label: 'Entrada', value: 'Entrada' },
  { label: 'Saída', value: 'Saida' }
];

type FilterOption = { label: string; value: string };

function tipoTone(value: TipoMovimentacao): StatusTone {
  return value === 'Entrada' ? 'success' : 'neutral';
}

function movimentacaoStatusTone(statusCodigo: string): StatusTone {
  return statusCodigo === 'EFETIVADA' ? 'success' : 'neutral';
}

function getMovementDescriptor(item: MovimentacaoResumo) {
  if (item.faturaCartaoId) {
    return {
      icon: <CreditCardOutlined />,
      label: 'Fatura do cartão',
      tone: 'positive' as const
    };
  }

  if (item.contaReceberId) {
    return {
      icon: <DollarCircleOutlined />,
      label: 'Conta a receber',
      tone: 'positive' as const
    };
  }

  if (item.contaPagarId) {
    return {
      icon: <FileTextOutlined />,
      label: 'Conta a pagar',
      tone: 'negative' as const
    };
  }

  if (item.tipo === 'Entrada') {
    return {
      icon: <ArrowDownOutlined />,
      label: 'Entrada avulsa',
      tone: 'positive' as const
    };
  }

  return {
    icon: <ArrowUpOutlined />,
    label: 'Saída avulsa',
    tone: 'negative' as const
  };
}

function valorAssinado(item: MovimentacaoResumo) {
  return item.tipo === 'Entrada' ? item.valor : -item.valor;
}

function formatValorAssinado(valor: number) {
  return `${valor >= 0 ? '+' : '−'}${formatCurrencyBRL(Math.abs(valor))}`;
}

const iconeTom = {
  entrada: 'bg-primary/12 text-primary',
  fatura: 'bg-secondary/15 text-secondary',
  saida: 'bg-on-surface/6 text-on-surface-variant'
};

/**
 * Card do Extrato no celular, com as mesmas informações da linha da web: ícone + descrição, origem
 * (conta a pagar/receber, fatura, avulsa), conta bancária, responsável, valor assinado, tipo e status.
 * A data fica no cabeçalho fixo do dia ("SEX, 20 DEZ").
 */
export function MovimentacaoMobileCard({ item, showDate = false }: { item: MovimentacaoResumo; showDate?: boolean }) {
  const descriptor = getMovementDescriptor(item);
  const entrada = item.tipo === 'Entrada';
  const tom = entrada ? iconeTom.entrada : item.faturaCartaoId ? iconeTom.fatura : iconeTom.saida;
  const titulo = item.observacao?.trim() || descriptor.label;
  const valor = formatCurrencyBRL(Math.abs(item.valor));
  const efetivada = item.statusCodigo === 'EFETIVADA';
  const data = showDate ? formatShortDay(item.dataMovimentacao) : null;
  const linha3 = [data, item.observacao?.trim() ? descriptor.label : null, item.responsavelNome].filter(Boolean).join(' · ');
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span aria-hidden="true" className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-sm ${tom}`}>
        {descriptor.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <span className="line-clamp-2 min-w-0 break-words text-sm font-bold leading-snug text-on-surface">{titulo}</span>
          <span
            aria-label={`${entrada ? 'entrada' : 'saída'} de ${valor}`}
            className={`shrink-0 whitespace-nowrap text-sm font-bold tabular-nums ${entrada ? 'text-primary' : 'text-on-surface'}`}
          >
            {entrada ? '+' : '−'}{valor}
          </span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 truncate text-xs text-on-surface">
            <WalletOutlined className="text-[11px] text-on-surface-variant" />
            <span className="truncate">{item.contaBancariaNome ?? '---'}</span>
          </span>
          <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold ${entrada ? 'bg-primary/12 text-primary' : 'bg-on-surface/8 text-on-surface-variant'}`}>
            {entrada ? 'Entrada' : 'Saída'}
          </span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[11px] text-on-surface-variant" data-testid="extrato-card-linha3">{linha3}</span>
          {item.statusNome ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${efetivada ? 'bg-success' : 'bg-warning'}`} />
              <span className={efetivada ? undefined : 'text-warning'}>{item.statusNome}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function totalDoDia(items: MovimentacaoResumo[]) {
  const total = items.reduce((soma, item) => soma + valorAssinado(item), 0);
  return (
    <span className={`font-semibold tabular-nums ${total >= 0 ? 'text-primary' : 'text-on-surface-variant'}`}>
      <span className="sr-only">Total do dia: </span>
      {formatValorAssinado(total)}
    </span>
  );
}

type TotaisConta = MovimentacaoResumoContaBancariaResponse[];

/** Totais por conta bancária (os mesmos dos cabeçalhos de grupo da web), recolhíveis no celular. */
function ExtratoPorContaCompacto({ contas }: { contas: TotaisConta }) {
  if (!contas.length) return null;
  return (
    <details className="group col-span-full rounded-2xl border border-on-surface/6 bg-surface-container-low" data-testid="extrato-por-conta">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-xs font-bold text-on-surface">
        <span className="inline-flex items-center gap-2"><WalletOutlined className="text-primary" /> Por conta bancária ({contas.length})</span>
        <span aria-hidden="true" className="material-symbols-outlined text-lg text-on-surface-variant transition-transform group-open:rotate-180">expand_more</span>
      </summary>
      <ul className="m-0 grid list-none gap-0 divide-y divide-on-surface/5 border-t border-on-surface/6 p-0">
        {contas.map((conta) => {
          const saldo = conta.saldo ?? (conta.totalEntradas ?? 0) - (conta.totalSaidas ?? 0);
          const qtd = conta.totalRegistros ?? 0;
          return (
            <li key={conta.contaBancariaId ?? 'sem-conta'} className="px-4 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-bold text-on-surface">{conta.contaBancariaNome ?? '(Sem conta)'}</span>
                <span className={`shrink-0 text-sm font-bold tabular-nums ${saldo >= 0 ? 'text-primary' : 'text-error'}`}>
                  <span className="sr-only">Saldo: </span>{formatValorAssinado(saldo)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
                <span>{qtd} {qtd === 1 ? 'movimentação' : 'movimentações'}</span>
                <span className="tabular-nums">
                  <span className="text-primary">+{formatCurrencyBRL(conta.totalEntradas ?? 0)}</span> · −{formatCurrencyBRL(conta.totalSaidas ?? 0)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function ExtratoResumoCompacto({ entradas, saidas, saldo }: { entradas: number; saidas: number; saldo: number }) {
  return (
    <article aria-label="Resumo do período" className="col-span-full rounded-2xl border border-on-surface/6 bg-surface-container-low p-4">
      <span className="block text-xs font-medium text-on-surface-variant">Saldo do período</span>
      <span className={`mt-0.5 block text-2xl font-black tracking-tight tabular-nums ${saldo >= 0 ? 'text-primary' : 'text-error'}`}>
        {formatValorAssinado(saldo)}
      </span>
      <dl className="mb-0 mt-3 grid grid-cols-2 gap-3 border-t border-on-surface/6 pt-3">
        <div className="min-w-0">
          <dt className="text-xs text-on-surface-variant">Entradas</dt>
          <dd className="m-0 truncate text-sm font-bold tabular-nums text-primary">+{formatCurrencyBRL(entradas)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-on-surface-variant">Saídas</dt>
          <dd className="m-0 truncate text-sm font-bold tabular-nums text-on-surface">−{formatCurrencyBRL(saidas)}</dd>
        </div>
      </dl>
    </article>
  );
}

function getDefaultMovimentacaoFilters(): MovimentacaoFilters {
  const { start, end } = monthRange(currentMonthIso());
  return {
    page: 1,
    pageSize: 50,
    search: '',
    dataInicial: start,
    dataFinal: end,
    sortBy: 'dataMovimentacao',
    sortDirection: 'Desc',
    contaBancariaIds: undefined,
    responsavelIds: undefined,
    pessoaIds: undefined,
    tipo: undefined,
  };
}

export function MovimentacoesPage() {
  const navigate = useNavigate();
  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const urlParams = new URLSearchParams(window.location.search);
  const contaBancariaInicial = urlParams.get('contaBancariaId');
  const dataInicialParam = urlParams.get('dataInicial') ?? undefined;
  const dataFinalParam = urlParams.get('dataFinal') ?? undefined;

  const [defaultFilters] = useState(getDefaultMovimentacaoFilters);

  const hasUrlParams = !!(contaBancariaInicial || dataInicialParam || dataFinalParam);
  const urlOverrides: Partial<MovimentacaoFilters> | undefined = hasUrlParams
    ? {
        contaBancariaIds: contaBancariaInicial ? [contaBancariaInicial] : undefined,
        dataInicial: dataInicialParam,
        dataFinal: dataFinalParam,
      }
    : undefined;

  const { filters, setFilters, clearFilters, isModified, activeCount } = usePersistedFilters(
    'filters:movimentacoes',
    defaultFilters,
    urlOverrides
  );
  // PERF-02: texto espera a digitação parar; página e selects aplicam na hora.
  const deferredFilters = useDebouncedFilters(filters);

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['movimentacoes', 'list', deferredFilters],
    queryFn: () => financeiroApi.movimentacoes.listar(deferredFilters),
    staleTime: 30_000,
    placeholderData: (prev) => prev
  });

  const { data: contasBancariasData } = useContasBancariasOptions();
  const contaBancariaOptions: FilterOption[] = (contasBancariasData?.items ?? []).map((item) => ({
    label: `${item.nome} - ${item.banco}`,
    value: item.id
  }));

  const { data: pessoasData } = usePessoasOptions();
  const responsavelOptions: FilterOption[] = (pessoasData?.items ?? []).map((item) => ({
    label: item.nome,
    value: item.id
  }));
  const pessoaOptions: FilterOption[] = responsavelOptions;

  const errorMessage = error instanceof Error ? error.message : error ? 'Falha ao carregar as movimentações.' : undefined;

  const groupByContaBancaria = useCallback((item: MovimentacaoResumo) => item.contaBancariaNome ?? '(Sem conta)', []);

  const paginaParcial = (data?.totalItems ?? 0) > (data?.items.length ?? 0);
  const totaisPorConta = data?.summary?.porContaBancaria;
  const renderContaBancariaHeader = useCallback((key: string, items: MovimentacaoResumo[]) => {
    // BUG-20: o total por conta vem do summary (todas as páginas do filtro); somar a página só
    // como último recurso, quando a API não mandar a conta.
    const contaId = items[0]?.contaBancariaId ?? null;
    const doServidor = totaisPorConta?.find((t) => (t.contaBancariaId ?? null) === contaId);
    const totalEntradas = doServidor?.totalEntradas ?? items.filter((i) => i.tipo === 'Entrada').reduce((s, i) => s + i.valor, 0);
    const totalSaidas = doServidor?.totalSaidas ?? items.filter((i) => i.tipo === 'Saida').reduce((s, i) => s + i.valor, 0);
    const saldo = doServidor?.saldo ?? totalEntradas - totalSaidas;
    const quantidade = doServidor?.totalRegistros ?? items.length;
    const soDaPagina = !doServidor && paginaParcial;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <WalletOutlined className="text-primary" />
          <span className="text-sm font-bold text-on-surface">{key}</span>
          <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
            {quantidade} {quantidade === 1 ? 'movimentação' : 'movimentações'}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs font-bold">
          {totalEntradas > 0 && <span className="text-primary">+{formatCurrencyBRL(totalEntradas)}</span>}
          {totalSaidas > 0 && <span className="text-on-surface-variant">-{formatCurrencyBRL(totalSaidas)}</span>}
          <span className={saldo >= 0 ? 'text-primary' : 'text-error'}>
            {soDaPagina ? 'Saldo nesta página' : 'Saldo'}: {saldo >= 0 ? '+' : ''}{formatCurrencyBRL(saldo)}
          </span>
        </div>
      </div>
    );
  }, [paginaParcial, totaisPorConta]);

  const resumo = useMemo(() => {
    const totalEntradas = data?.summary?.totalEntradas ?? 0;
    const totalSaidas = data?.summary?.totalSaidas ?? 0;
    const saldoLiquido = data?.summary?.saldoLiquido ?? 0;
    const totalRegistros = data?.summary?.totalRegistros ?? 0;
    const ultimoEvento = data?.items[0]?.dataMovimentacao;

    return {
      totalEntradas,
      totalSaidas,
      saldoLiquido,
      totalRegistros,
      ultimoEvento
    };
  }, [data]);

  const richExportColumns: RichColumn<MovimentacaoResumo>[] = [
    {
      header: 'Data',
      value: (r) => formatDateBR(r.dataMovimentacao),
      cellStyle: STYLE.DATA_TEXT,
      width: 12,
    },
    {
      header: 'Descrição',
      value: (r) => r.observacao ?? '',
      cellStyle: STYLE.DATA_TEXT,
      width: 42,
    },
    {
      header: 'Tipo',
      value: (r) => (r.tipo === 'Entrada' ? 'Entrada' : 'Saída'),
      cellStyle: STYLE.DATA_TEXT,
      width: 10,
    },
    {
      header: 'Conta bancária',
      value: (r) => r.contaBancariaNome ?? '',
      cellStyle: STYLE.DATA_TEXT,
      width: 24,
    },
    {
      header: 'Responsável',
      value: (r) => r.responsavelNome ?? '',
      cellStyle: STYLE.DATA_TEXT,
      width: 20,
    },
    {
      header: 'Valor (R$)',
      value: (r) => (r.tipo === 'Saida' ? -r.valor : r.valor),
      cellStyle: (r) => (r.tipo === 'Entrada' ? STYLE.DATA_CURRENCY_POS : STYLE.DATA_CURRENCY_NEG),
      // Mesma regra do card Saldo Líquido (summary do backend): transferência entre contas não é
      // receita nem despesa, então fica fora do total.
      totalValue: (rows) =>
        rows
          .filter((r) => !r.transferenciaId)
          .reduce((sum, r) => sum + (r.tipo === 'Entrada' ? r.valor : -r.valor), 0),
      totalStyle: STYLE.TOTAL_CURRENCY,
      width: 16,
    },
    {
      header: 'Status',
      value: (r) => r.statusNome ?? '',
      cellStyle: STYLE.DATA_TEXT,
      width: 14,
    },
  ];

  function buildExportFilters(): Array<[string, string]> {
    const result: Array<[string, string]> = [];
    if (filters.dataInicial || filters.dataFinal) {
      const de = filters.dataInicial ? formatDateBR(filters.dataInicial) : 'início';
      const ate = filters.dataFinal ? formatDateBR(filters.dataFinal) : 'hoje';
      result.push(['Período:', `${de} – ${ate}`]);
    }
    if (filters.tipo) {
      result.push(['Tipo:', filters.tipo === 'Entrada' ? 'Entrada' : 'Saída']);
    }
    if (filters.contaBancariaIds?.length) {
      const nomes = contaBancariaOptions
        .filter((o) => filters.contaBancariaIds!.includes(o.value))
        .map((o) => o.label)
        .join(', ');
      result.push(['Conta:', nomes || filters.contaBancariaIds.join(', ')]);
    }
    if (filters.responsavelIds?.length) {
      const nomes = responsavelOptions
        .filter((o) => filters.responsavelIds!.includes(o.value))
        .map((o) => o.label)
        .join(', ');
      result.push(['Responsável:', nomes || filters.responsavelIds.join(', ')]);
    }
    if (filters.pessoaIds?.length) {
      const nomes = pessoaOptions
        .filter((o) => filters.pessoaIds!.includes(o.value))
        .map((o) => o.label)
        .join(', ');
      result.push(['Pessoa:', nomes || filters.pessoaIds.join(', ')]);
    }
    if (filters.search) {
      result.push(['Busca:', filters.search]);
    }
    return result;
  }

  const printColumns: PrintColumn<MovimentacaoResumo>[] = [
    { header: 'Data', value: (r) => formatDateBR(r.dataMovimentacao) },
    { header: 'Descrição', value: (r) => r.observacao ?? '' },
    { header: 'Tipo', value: (r) => (r.tipo === 'Entrada' ? 'Entrada' : 'Saída') },
    { header: 'Conta Bancária', value: (r) => r.contaBancariaNome ?? '' },
    { header: 'Responsável', value: (r) => r.responsavelNome ?? '' },
    {
      header: 'Valor (R$)',
      value: (r) => formatCurrencyBRL(r.valor),
      cellClass: (r) => (r.tipo === 'Entrada' ? 'pos' : 'neg'),
      align: 'right',
      totalValue: (rows) =>
        formatCurrencyBRL(
          rows.reduce((sum, r) => sum + (r.tipo === 'Entrada' ? r.valor : -r.valor), 0),
        ),
    },
    { header: 'Status', value: (r) => r.statusNome ?? '' },
  ];

  function handlePdfExport(rows: MovimentacaoResumo[]) {
    const totalEntradas = rows.filter((r) => r.tipo === 'Entrada').reduce((s, r) => s + r.valor, 0);
    const totalSaidas = rows.filter((r) => r.tipo === 'Saida').reduce((s, r) => s + r.valor, 0);
    const saldo = totalEntradas - totalSaidas;
    openPrintReport({
      title: 'Extrato de Movimentações',
      filters: buildExportFilters(),
      summary: [
        { label: 'Entradas', value: formatCurrencyBRL(totalEntradas), type: 'pos' },
        { label: 'Saídas', value: formatCurrencyBRL(totalSaidas), type: 'neg' },
        { label: 'Saldo Líquido', value: formatCurrencyBRL(saldo), type: saldo >= 0 ? 'neutral' : 'neg' },
      ],
      columns: printColumns,
      rows,
      showTotals: true,
      groupByDate: true,
      dateValue: (r) => r.dataMovimentacao,
      signedValue: (r) => r.tipo === 'Entrada' ? r.valor : -r.valor,
    });
  }

  function handleMobileExport(rows: MovimentacaoResumo[]) {
    const totalEntradas = rows.filter((r) => r.tipo === 'Entrada').reduce((s, r) => s + r.valor, 0);
    const totalSaidas = rows.filter((r) => r.tipo === 'Saida').reduce((s, r) => s + r.valor, 0);
    const saldo = totalEntradas - totalSaidas;
    openMobilePrintReport({
      title: 'Extrato de Movimentações',
      filters: buildExportFilters(),
      summary: [
        { label: 'Entradas', value: formatCurrencyBRL(totalEntradas), type: 'pos' },
        { label: 'Saídas', value: formatCurrencyBRL(totalSaidas), type: 'neg' },
        { label: 'Saldo Líquido', value: formatCurrencyBRL(saldo), type: saldo >= 0 ? 'neutral' : 'neg' },
      ],
      rows,
      dateValue: (r) => r.dataMovimentacao,
      descriptionValue: (r) => r.observacao ?? '',
      subtitleValue: (r) => r.contaBancariaNome ?? '',
      signedValue: (r) => (r.tipo === 'Entrada' ? r.valor : -r.valor),
    });
  }

  // Colunas do CSV do ExportButton (o XLSX e o PDF têm exportação própria).
  const exportColumns = [
    { header: 'Data', value: (r: MovimentacaoResumo) => r.dataMovimentacao },
    { header: 'Descrição', value: (r: MovimentacaoResumo) => r.observacao ?? '' },
    { header: 'Tipo', value: (r: MovimentacaoResumo) => r.tipo },
    { header: 'Conta bancária', value: (r: MovimentacaoResumo) => r.contaBancariaNome ?? '' },
    { header: 'Responsável', value: (r: MovimentacaoResumo) => r.responsavelNome ?? '' },
    { header: 'Valor', value: (r: MovimentacaoResumo) => r.valor },
    { header: 'Status', value: (r: MovimentacaoResumo) => r.statusNome ?? '' },
  ];

  return (
    <ListPageShell
      actions={
        <div className="flex gap-2">
          <ExportButton
            fetchPage={financeiroApi.movimentacoes.listar}
            filters={filters}
            columns={exportColumns}
            filename="extrato"
            label="XLSX"
            onExport={(rows) =>
              downloadRichExport({
                title: 'Extrato de Movimentações',
                filename: 'extrato',
                sheetName: 'Extrato',
                filters: buildExportFilters(),
                columns: richExportColumns,
                rows,
                showTotals: true,
              })
            }
          />
          <ExportButton
            fetchPage={financeiroApi.movimentacoes.listar}
            filters={filters}
            columns={exportColumns}
            filename="extrato"
            label="PDF"
            onExport={(rows) => (prefersCompactReport() ? handleMobileExport(rows) : handlePdfExport(rows))}
          />
        </div>
      }
      summary={
        compacto ? (
          <>
            <ExtratoResumoCompacto entradas={resumo.totalEntradas} saidas={resumo.totalSaidas} saldo={resumo.saldoLiquido} />
            <ExtratoPorContaCompacto contas={totaisPorConta ?? []} />
          </>
        ) : (
          <>
            <SummaryCard label="Entradas" value={formatCurrencyBRL(resumo.totalEntradas)} accent="primary" />
            <SummaryCard label="Saídas" value={formatCurrencyBRL(resumo.totalSaidas)} accent="error" />
            <SummaryCard label="Saldo Líquido" value={formatCurrencyBRL(resumo.saldoLiquido)} accent={resumo.saldoLiquido >= 0 ? 'primary' : 'error'} highlight />
          </>
        )
      }
      filters={
      <FilterCard className="space-y-4" onClear={isModified ? clearFilters : undefined} activeCount={activeCount}>
        {/* Linha 1: Período + Tipo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <FilterField label="De">
            <DateInput
              compact
              ariaLabel="Data inicial"
              value={filters.dataInicial ?? ''}
              onChange={(value) => setFilters((prev) => ({ ...prev, dataInicial: value || undefined, page: 1 }))}
            />
          </FilterField>

          <FilterField label="Até">
            <DateInput
              compact
              ariaLabel="Data final"
              value={filters.dataFinal ?? ''}
              onChange={(value) => setFilters((prev) => ({ ...prev, dataFinal: value || undefined, page: 1 }))}
            />
          </FilterField>

          <FilterField label="Tipo">
            <SelectFilter
              ariaLabel="Tipo"
              icon={<FilterOutlined />}
              options={tipoOptions}
              value={filters.tipo ?? ''}
              onChange={(next) => setFilters((prev) => ({ ...prev, tipo: (next || undefined) as TipoMovimentacao | undefined, page: 1 }))}
            />
          </FilterField>

        </div>

        {/* Linha 2: Conta + Pessoa + Responsável + Busca */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2fr] gap-3">
          <FilterField label="Conta bancária">
            <MultiSelectFilter
              ariaLabel="Filtro de conta bancária"
              icon={<WalletOutlined />}
              placeholder="Todas as contas"
              options={contaBancariaOptions}
              value={filters.contaBancariaIds ?? []}
              onChange={(next) =>
                setFilters((prev) => ({ ...prev, contaBancariaIds: next.length ? next : undefined, page: 1 }))
              }
              searchable
            />
          </FilterField>

          <FilterField label="Pessoa">
            <MultiSelectFilter
              ariaLabel="Filtro de pessoa (recebedor/pagador)"
              icon={<TeamOutlined />}
              placeholder="Todas as pessoas"
              options={pessoaOptions}
              value={filters.pessoaIds ?? []}
              onChange={(next) =>
                setFilters((prev) => ({ ...prev, pessoaIds: next.length ? next : undefined, page: 1 }))
              }
              searchable
            />
          </FilterField>

          <FilterField label="Responsável">
            <MultiSelectFilter
              ariaLabel="Filtro de responsável"
              icon={<UserOutlined />}
              placeholder="Todos os responsáveis"
              options={responsavelOptions}
              value={filters.responsavelIds ?? []}
              onChange={(next) =>
                setFilters((prev) => ({ ...prev, responsavelIds: next.length ? next : undefined, page: 1 }))
              }
              searchable
            />
          </FilterField>

          <FilterField label="Buscar">
            <FilterInputWrapper icon={<SearchOutlined />}>
              <input
                className={filterInputClass}
                placeholder="Filtrar por observação..."
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))}
              />
              {filters.search && (
                <button
                  aria-label="Limpar busca"
                  onClick={() => setFilters(prev => ({ ...prev, search: '', page: 1 }))}
                  className="tap-44 px-1 text-base leading-none text-on-surface-variant hover:text-on-surface shrink-0"
                >×</button>
              )}
            </FilterInputWrapper>
          </FilterField>
        </div>
      </FilterCard>
      }
    >
      {/* Main Ledger Section */}
      <div className="bg-surface-container-low rounded-3xl overflow-clip border border-on-surface/5">
        <AppDataTable
          rowKey="id"
          loading={isFetching}
          errorMessage={errorMessage}
          emptyMessage="Nenhuma movimentação encontrada."
          onRetry={() => void refetch()}
          dataSource={data?.items ?? []}
          // UX-M-16: no celular o card inteiro abre o detalhe (a coluna de ações fica oculta).
          onRowClick={(record: MovimentacaoResumo) => navigate(`/movimentacoes/${record.id}`)}
          // Web e celular: grupos por conta bancária; no celular, com subcabeçalhos por dia dentro de cada conta.
          groupBy={groupByContaBancaria}
          renderGroupHeader={renderContaBancariaHeader}
          mobileDayGroups={{
            getDate: (item) => item.dataMovimentacao,
            enabled: !filters.sortBy || filters.sortBy === 'dataMovimentacao',
            renderHeaderExtra: totalDoDia
          }}
          renderMobileCard={(item, { showDate }) => <MovimentacaoMobileCard item={item} showDate={showDate} />}
          columns={[
            {
              title: 'Data',
              dataIndex: 'dataMovimentacao',
              key: 'dataMovimentacao',
              mobileRole: 'date',
              render: (value) => <span className="text-sm font-medium text-on-surface-variant">{formatDateBR(String(value))}</span>
            },
            {
              title: 'Descrição',
              dataIndex: 'observacao',
              key: 'observacao',
              mobileRole: 'title',
              render: (value, record: MovimentacaoResumo) => {
                const descriptor = getMovementDescriptor(record);
                const isPositive = record.tipo === 'Entrada';

                return (
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center border ${isPositive ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-surface-container border-on-surface/5 text-on-surface-variant'}`}>
                      {descriptor.icon}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-semibold text-on-surface">{value ?? descriptor.label}</span>
                      <span className="text-[10px] text-on-surface-variant uppercase font-bold tracking-tighter">{descriptor.label}</span>
                    </div>
                  </div>
                );
              }
            },
            {
              title: 'Tipo',
              dataIndex: 'tipo',
              key: 'tipo',
              mobileRole: 'status',
              render: (_value, record: MovimentacaoResumo) => (
                <StatusBadge label={record.tipo} tone={tipoTone(record.tipo)} />
              )
            },
            {
              title: 'Conta',
              dataIndex: 'contaBancariaNome',
              key: 'contaBancariaNome',
              mobileRole: 'subtitle',
              render: (value, record: MovimentacaoResumo) => (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-on-surface-variant font-medium">
                    <WalletOutlined className="text-xs" />
                    <span className="text-sm">{value ?? '---'}</span>
                  </div>
                  {record.responsavelNome && (
                    <div className="flex items-center gap-2 text-primary/70 text-[10px] font-bold uppercase">
                      <UserOutlined className="text-[10px]" />
                      <span>{record.responsavelNome}</span>
                    </div>
                  )}
                </div>
              )
            },
            {
              title: 'Valor',
              dataIndex: 'valor',
              key: 'valor',
              align: 'right',
              mobileRole: 'value',
              render: (value, record: MovimentacaoResumo) => {
                const isPositive = record.tipo === 'Entrada';
                const prefix = isPositive ? '+' : '-';

                return (
                  <div className="flex flex-col items-end">
                      <span className={`text-sm font-headline font-extrabold ${isPositive ? 'text-primary' : 'text-on-surface'}`}>
                        {`${prefix} ${formatCurrencyBRL(Math.abs(Number(value)))}`}
                      </span>
                      {record.statusNome && (
                        <StatusBadge label={record.statusNome} tone={movimentacaoStatusTone(record.statusCodigo)} />
                      )}
                  </div>
                );
              }
            },
            {
              title: 'Responsável',
              dataIndex: 'responsavelNome',
              key: 'responsavelNome',
              mobileRole: 'hidden',
              render: (value) => (
                <div className="flex items-center gap-2 text-primary/70">
                  <UserOutlined className="text-[10px]" />
                  <span className="text-xs font-bold uppercase">{value ?? '---'}</span>
                </div>
              )
            },
          ]}
          sort={toTableSort(filters.sortBy, filters.sortDirection)}
          onTableChange={(pagination, _f, sorter) => {
            const s = Array.isArray(sorter) ? sorter[0] : sorter;
            const sortKey =
              typeof s?.columnKey === 'string'
                ? s.columnKey
                : typeof s?.field === 'string'
                  ? s.field
                  : undefined;

            setFilters((current) => ({
              ...current,
              page: pagination.current ?? current.page,
              pageSize: pagination.pageSize ?? current.pageSize,
              sortBy: sortKey,
              sortDirection: s?.order === 'ascend' ? 'Asc' : s?.order === 'descend' ? 'Desc' : undefined
            }));
          }}
          pagination={{
            current: data?.page ?? filters.page,
            pageSize: data?.pageSize ?? filters.pageSize,
            total: data?.totalItems ?? 0,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50', '100'],
            showTotal: (total, range) => `${range[0]}–${range[1]} de ${total} registros`,
            onChange: (page, pageSize) =>
              setFilters((current) => ({
                ...current,
                page,
                pageSize
              }))
          }}
        />
      </div>
    </ListPageShell>
  );
}
