import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePersistedFilters } from '../../hooks/usePersistedFilters';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOutlined, SearchOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { AppDataTable } from '../../components/data/AppDataTable';
import { Button } from '../../components/ui/Button';
import { ExportButton } from '../../components/data/ExportButton';
import { ImportarFaturaModal } from './ImportarFaturaModal';
import { IconActionButton } from '../../components/data/IconActionButton';
import { DateInput } from '../../components/forms/DateInput';
import {
  FilterCard,
  FilterField,
  FilterInputWrapper,
  filterInputClass,
  ListPageShell,
  MultiSelectFilter,
  SummaryCard
} from '../../components/layout';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR, formatMonthYearBR } from '../../shared/date';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { openMobilePrintReport } from '../../shared/export/printReportMobile';
import { isPwa } from '../../shared/export/isPwa';
import { STYLE } from '../../shared/export/workbook';
import type { CartaoResumo } from '../../types/cadastros';
import type { FaturaFilters, FaturaResumo, StatusFaturaCodigo } from '../../types/financeiro';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';

const defaultFilters: FaturaFilters = {
  page: 1,
  pageSize: 20,
  search: '',
  cartaoId: undefined,
  competencias: undefined,
  statusCodigo: undefined,
  statusCodigos: ['ABERTA', 'FECHADA'],
  dataVencimentoInicial: undefined,
  dataVencimentoFinal: undefined,
  dataFechamentoInicial: undefined,
  dataFechamentoFinal: undefined
};

const statusOptions: Array<{ label: string; value: StatusFaturaCodigo }> = [
  { label: 'Aberta', value: 'ABERTA' },
  { label: 'Fechada', value: 'FECHADA' },
  { label: 'Paga', value: 'PAGA' }
];

function generateCompetenciaOptions() {
  const options: Array<{ value: string; label: string }> = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    options.push({ value: `${year}-${month}`, label: `${month}/${year}` });
  }
  return options;
}

const competenciaOptions = generateCompetenciaOptions();

function buildInitialFilters(searchParams: URLSearchParams): FaturaFilters {
  const competencia = searchParams.get('competencia');
  return {
    ...defaultFilters,
    cartaoId: searchParams.get('cartaoId') || undefined,
    competencias: competencia ? [competencia] : undefined
  };
}

function toArrayFilter<T>(value?: T | T[]) {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function getLimitBase(cartao?: CartaoResumo) {
  return cartao?.limiteEfetivo ?? cartao?.limiteCredito ?? null;
}

function getLimitAvailable(cartao?: CartaoResumo) {
  const limiteBase = getLimitBase(cartao);

  if (!cartao) {
    return null;
  }

  if (cartao.limiteDisponivel !== null) {
    return cartao.limiteDisponivel;
  }

  if (limiteBase === null) {
    return null;
  }

  return Math.max(0, limiteBase - cartao.limiteComprometido);
}

function StatusBadge({ codigo, nome }: { codigo: StatusFaturaCodigo; nome: string }) {
  const paga = codigo === 'PAGA';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
        paga ? 'bg-primary/15 text-primary' : 'bg-amber-400/15 text-amber-400'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${paga ? 'bg-primary' : 'bg-amber-400'}`} />
      {nome}
    </span>
  );
}

export function FaturasPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [importarModalOpen, setImportarModalOpen] = useState(false);
  const origemContaCartao = searchParams.get('origem') === 'conta-cartao';

  const urlOverrides = useMemo(() => {
    const competencia = searchParams.get('competencia');
    const cartaoId = searchParams.get('cartaoId');
    return (competencia || cartaoId)
      ? { cartaoId: cartaoId || undefined, competencias: competencia ? [competencia] : undefined }
      : undefined;
  }, [searchParams]);

  const { filters, setFilters, clearFilters, isModified } = usePersistedFilters(
    'filters:faturas',
    defaultFilters,
    urlOverrides
  );
  // PERF-02: texto espera a digitação parar; página e selects aplicam na hora.
  const deferredFilters = useDebouncedFilters(filters);

  // Atualiza filtros quando URL muda (deep-link vindo do dashboard)
  useEffect(() => {
    if (!urlOverrides) return;
    setFilters((prev) => ({ ...prev, ...urlOverrides }));
  }, [urlOverrides]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isFetching, error } = useQuery({
    queryKey: ['faturas', 'list', deferredFilters],
    queryFn: () => financeiroApi.faturas.listar(deferredFilters),
    staleTime: 30_000,
    placeholderData: (prev) => prev
  });

  const { data: cartoesData } = useQuery({
    queryKey: ['cartoes', 'options'],
    queryFn: () => cadastrosApi.cartoes.listar({ page: 1, pageSize: 200, search: '', ativo: true }),
    staleTime: 5 * 60_000
  });

  const cartoes = cartoesData?.items ?? [];
  const errorMessage = error instanceof Error ? error.message : error ? 'Falha ao carregar faturas.' : undefined;

  const cartoesById = useMemo(() => new Map(cartoes.map((cartao) => [cartao.id, cartao])), [cartoes]);

  const resumoGeral = useMemo(() => {
    const totalRegistros = data?.summary?.totalRegistros ?? data?.totalItems ?? 0;
    const valorTotal = data?.summary?.valorTotal ?? 0;
    const proximaFatura =
      [...(data?.items ?? [])]
        .filter((item) => item.statusCodigo === 'ABERTA')
        .sort((left, right) => left.dataVencimento.localeCompare(right.dataVencimento))[0] ??
      [...(data?.items ?? [])].sort((left, right) => left.dataVencimento.localeCompare(right.dataVencimento))[0];
    const limiteTotalDisponivel = cartoes.reduce((total, cartao) => total + (getLimitAvailable(cartao) ?? 0), 0);
    const cartoesMonitorados = data?.summary?.porCartao.length ?? 0;

    return {
      totalRegistros,
      valorTotal,
      proximaFatura,
      limiteTotalDisponivel,
      cartoesMonitorados
    };
  }, [cartoes, data]);

  // Cartão selecionado no filtro (para pré-selecionar no modal de importação)
  const cartaoIdFiltrado = useMemo((): string | undefined => {
    const rawId = filters.cartaoId;
    const rawIds = filters.cartaoIds;
    const ids: string[] = Array.isArray(rawIds) ? rawIds : Array.isArray(rawId) ? rawId : rawId ? [rawId] : [];
    return ids.length === 1 ? ids[0] : undefined;
  }, [filters.cartaoId, filters.cartaoIds]);

  const groupByCompetencia = useCallback((item: FaturaResumo) => formatMonthYearBR(item.competencia), []);

  const porCompetencia = data?.summary?.porCompetencia;
  const renderCompetenciaHeader = useCallback((key: string, items: FaturaResumo[]) => {
    // Total da competência vem do resumo do servidor (todas as páginas), não só das linhas visíveis.
    const resumoCompetencia = porCompetencia?.find((item) => item.chave === items[0]?.competencia);
    const total = resumoCompetencia?.valorTotal ?? items.reduce((s, i) => s + i.valorTotal, 0);
    const quantidade = resumoCompetencia?.quantidadeFaturas ?? items.length;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-on-surface">{key}</span>
          <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
            {quantidade > items.length ? `${items.length} de ${quantidade} faturas` : `${quantidade} ${quantidade === 1 ? 'fatura' : 'faturas'}`}
          </span>
        </div>
        <span className="text-xs font-bold text-on-surface-variant">{formatCurrencyBRL(total)}</span>
      </div>
    );
  }, [porCompetencia]);

  const richExportColumns: RichColumn<FaturaResumo>[] = [
    { header: 'Competência', value: (r) => formatMonthYearBR(r.competencia), cellStyle: STYLE.DATA_TEXT, width: 14 },
    { header: 'Vencimento', value: (r) => formatDateBR(r.dataVencimento), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Fechamento', value: (r) => formatDateBR(r.dataFechamento), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Cartão', value: (r) => r.cartaoNome, cellStyle: STYLE.DATA_TEXT, width: 26 },
    { header: 'Itens', value: (r) => r.quantidadeItens, cellStyle: STYLE.DATA_TEXT, width: 8 },
    { header: 'Valor total (R$)', value: (r) => r.valorTotal, cellStyle: STYLE.DATA_CURRENCY, totalValue: (rows) => rows.reduce((s, r) => s + r.valorTotal, 0), width: 16 },
    { header: 'Status', value: (r) => r.statusNome, cellStyle: STYLE.DATA_TEXT, width: 12 },
  ];

  const printColumns: PrintColumn<FaturaResumo>[] = [
    { header: 'Competência', value: (r) => formatMonthYearBR(r.competencia) },
    { header: 'Vencimento', value: (r) => formatDateBR(r.dataVencimento) },
    { header: 'Cartão', value: (r) => r.cartaoNome },
    { header: 'Itens', value: (r) => String(r.quantidadeItens) },
    { header: 'Valor total (R$)', value: (r) => formatCurrencyBRL(r.valorTotal), align: 'right', totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + r.valorTotal, 0)) },
    { header: 'Status', value: (r) => r.statusNome },
  ];

  function buildExportFilters(): Array<[string, string]> {
    const result: Array<[string, string]> = [];
    if (filters.dataVencimentoInicial || filters.dataVencimentoFinal) {
      result.push(['Vencimento:', `${filters.dataVencimentoInicial ?? '—'} a ${filters.dataVencimentoFinal ?? '—'}`]);
    }
    if ((filters.competencias ?? []).length) result.push(['Competência:', (filters.competencias ?? []).join(', ')]);
    return result;
  }

  function handleXlsxExport(rows: FaturaResumo[]) {
    downloadRichExport({ title: 'Faturas', filename: 'faturas', sheetName: 'Faturas', filters: buildExportFilters(), columns: richExportColumns, rows, showTotals: true });
  }

  function handlePdfExport(rows: FaturaResumo[]) {
    const total = rows.reduce((s, r) => s + r.valorTotal, 0);
    openPrintReport({
      title: 'Faturas',
      filters: buildExportFilters(),
      summary: [{ label: 'Total consolidado', value: formatCurrencyBRL(total), type: 'neg' }],
      columns: printColumns, rows, showTotals: true,
      groupByDate: true,
      dateValue: (r) => r.dataVencimento,
      signedValue: (r) => -r.valorTotal,
    });
  }

  function handleMobileExport(rows: FaturaResumo[]) {
    openMobilePrintReport({
      title: 'Faturas',
      filters: buildExportFilters(),
      rows,
      dateValue: (r) => r.dataVencimento,
      descriptionValue: (r) => r.cartaoNome,
      subtitleValue: (r) => formatMonthYearBR(r.competencia),
      signedValue: (r) => -r.valorTotal,
    });
  }

  const fetchPageTyped = financeiroApi.faturas.listar as (f: typeof filters) => Promise<{ items: FaturaResumo[]; totalItems: number; totalPages: number }>;

  return (
    <>
    <ImportarFaturaModal
      open={importarModalOpen}
      onClose={() => setImportarModalOpen(false)}
      onSuccess={() => { void queryClient.invalidateQueries({ queryKey: ['faturas', 'list'] }); }}
      initialCartaoId={cartaoIdFiltrado}
    />
    <ListPageShell
      actions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>upload_file</span>}
            onClick={() => setImportarModalOpen(true)}
          >
            Importar PDF
          </Button>
          <ExportButton fetchPage={fetchPageTyped} filters={filters} columns={[]} filename="faturas" label="XLSX" onExport={handleXlsxExport} />
          <ExportButton fetchPage={fetchPageTyped} filters={filters} columns={[]} filename="faturas" label="PDF" onExport={(rows) => isPwa() ? handleMobileExport(rows) : handlePdfExport(rows)} />
        </div>
      }
      summaryColumns={4}
      summary={
        <>
          <SummaryCard
            label="Total consolidado"
            value={formatCurrencyBRL(resumoGeral.valorTotal)}
            accent="primary"
            highlight
          />
          <SummaryCard
            label="Próximo vencimento"
            value={resumoGeral.proximaFatura ? formatDateBR(resumoGeral.proximaFatura.dataVencimento) : '—'}
          />
          <SummaryCard
            label="Limite disponível"
            value={formatCurrencyBRL(resumoGeral.limiteTotalDisponivel)}
            accent="primary"
          />
          <SummaryCard
            label="Faturas filtradas"
            value={resumoGeral.totalRegistros}
            footer={`${resumoGeral.cartoesMonitorados || cartoes.length} cartão(ões) monitorados`}
          />
        </>
      }
      filters={
        <FilterCard onClear={isModified ? clearFilters : undefined}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterField label="Busca">
              <FilterInputWrapper icon={<SearchOutlined />}>
                <input
                  aria-label="Busca de faturas"
                  placeholder="Buscar por cartão ou competência..."
                  value={filters.search ?? ''}
                  onChange={(e) => setFilters((f) => ({ ...f, page: 1, search: e.target.value }))}
                  className={filterInputClass}
                />
              </FilterInputWrapper>
            </FilterField>
            <FilterField label="Cartão">
              <MultiSelectFilter
                ariaLabel="Cartão"
                options={[
                  ...cartoes.map((cartao) => ({ label: cartao.nome, value: cartao.id }))
                ]}
                value={toArrayFilter(filters.cartaoIds ?? filters.cartaoId)}
                onChange={(next) =>
                  setFilters((f) => ({
                    ...f,
                    page: 1,
                    cartaoId: undefined,
                    cartaoIds: next.length ? next : undefined
                  }))
                }
                searchable
              />
            </FilterField>
            <FilterField label="Status">
              <MultiSelectFilter
                ariaLabel="Status da fatura"
                options={statusOptions}
                value={toArrayFilter(filters.statusCodigos ?? filters.statusCodigo)}
                onChange={(next) =>
                  setFilters((f) => ({
                    ...f,
                    page: 1,
                    statusCodigo: undefined,
                    statusCodigos: next.length ? (next as StatusFaturaCodigo[]) : undefined
                  }))
                }
              />
            </FilterField>
            <FilterField label="Competência">
              <MultiSelectFilter
                ariaLabel="Competência"
                options={competenciaOptions}
                value={filters.competencias ?? []}
                onChange={(next) =>
                  setFilters((f) => ({
                    ...f,
                    page: 1,
                    competencias: next.length ? next : undefined
                  }))
                }
              />
            </FilterField>
            <FilterField label="Vencimento de">
              <DateInput
                compact
                ariaLabel="Vencimento inicial"
                value={filters.dataVencimentoInicial ?? ''}
                onChange={(value) => setFilters((f) => ({ ...f, page: 1, dataVencimentoInicial: value || undefined }))}
              />
            </FilterField>
            <FilterField label="Vencimento até">
              <DateInput
                compact
                ariaLabel="Vencimento final"
                value={filters.dataVencimentoFinal ?? ''}
                onChange={(value) => setFilters((f) => ({ ...f, page: 1, dataVencimentoFinal: value || undefined }))}
              />
            </FilterField>
            <FilterField label="Fechamento de">
              <DateInput
                compact
                ariaLabel="Fechamento inicial"
                value={filters.dataFechamentoInicial ?? ''}
                onChange={(value) => setFilters((f) => ({ ...f, page: 1, dataFechamentoInicial: value || undefined }))}
              />
            </FilterField>
            <FilterField label="Fechamento até">
              <DateInput
                compact
                ariaLabel="Fechamento final"
                value={filters.dataFechamentoFinal ?? ''}
                onChange={(value) => setFilters((f) => ({ ...f, page: 1, dataFechamentoFinal: value || undefined }))}
              />
            </FilterField>
          </div>
        </FilterCard>
      }
    >
      {origemContaCartao ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-primary">
          <p className="text-sm font-semibold">Compra no cartão localizada na fatura filtrada</p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            O filtro já foi ajustado para o cartão e a competência previstos no lançamento salvo.
          </p>
        </div>
      ) : null}

      <div className="bg-surface-container-low rounded-3xl overflow-hidden border border-white/5">
        <AppDataTable
          rowKey="id"
          loading={isFetching}
          errorMessage={errorMessage}
          emptyMessage="Nenhuma fatura encontrada."
          onRetry={() => void queryClient.invalidateQueries({ queryKey: ['faturas', 'list'] })}
          dataSource={data?.items ?? []}
          columns={[
            {
              title: 'Mês/Ano',
              dataIndex: 'competencia',
              key: 'competencia',
              // "Fechamento dd/mm/aaaa" não cabe na largura padrão de coluna de data e vazava sobre Vencimento.
              width: 196,
              sorter: true,
              mobileRole: 'title',
              render: (value, record: FaturaResumo) => (
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-white">{formatMonthYearBR(String(value))}</span>
                  <span className="text-xs text-on-surface-variant">Fechamento {formatDateBR(record.dataFechamento)}</span>
                </div>
              )
            },
            {
              title: 'Vencimento',
              dataIndex: 'dataVencimento',
              key: 'dataVencimento',
              sorter: true,
              mobileRole: 'date',
              render: (value) => <span className="text-sm text-on-surface-variant">{formatDateBR(String(value))}</span>
            },
            {
              title: 'Cartão Principal',
              dataIndex: 'cartaoNome',
              key: 'cartaoNome',
              sorter: true,
              mobileRole: 'subtitle',
              render: (value, record: FaturaResumo) => {
                const cartao = cartoesById.get(record.cartaoId);

                return (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-white">
                      {String(value)}
                      {cartao?.numeroFinal ? ` •••• ${cartao.numeroFinal}` : ''}
                    </span>
                    <span className="text-xs text-on-surface-variant">{record.quantidadeItens} item(ns)</span>
                  </div>
                );
              }
            },
            {
              title: 'Valor Total',
              dataIndex: 'valorTotal',
              key: 'valorTotal',
              align: 'right',
              sorter: true,
              mobileRole: 'value',
              render: (value, record: FaturaResumo) => (
                <span
                  className={`text-sm font-headline font-bold ${
                    record.statusCodigo === 'ABERTA' ? 'text-primary' : 'text-white'
                  }`}
                >
                  {formatCurrencyBRL(Number(value))}
                </span>
              )
            },
            {
              title: 'Status',
              dataIndex: 'statusCodigo',
              key: 'statusCodigo',
              sorter: true,
              mobileRole: 'status',
              render: (_value, record: FaturaResumo) => (
                <StatusBadge codigo={record.statusCodigo} nome={record.statusNome} />
              )
            },
            {
              title: 'Ações',
              key: 'acoes',
              width: 116,
              align: 'right',
              render: (_value, record: FaturaResumo) => (
                <IconActionButton label="Detalhar" icon={<EyeOutlined />} href={`/faturas/${record.id}`} type="text" />
              )
            }
          ]}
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
            total: data?.totalItems ?? 0
          }}
          groupBy={groupByCompetencia}
          renderGroupHeader={renderCompetenciaHeader}
        />
      </div>
    </ListPageShell>
    </>
  );
}
