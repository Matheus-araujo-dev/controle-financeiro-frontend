import { useCallback, useEffect, useMemo } from 'react';
import { usePersistedFilters } from '../../hooks/usePersistedFilters';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SearchOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppDataTable } from '../../components/data/AppDataTable';
import { FaturaMobileCard } from './FaturaMobileCard';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';

const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
import { StatusBadge } from '../../components/data/StatusBadge';
import { ExportButton } from '../../components/data/ExportButton';
import { ImportarFaturaDropzone } from './ImportarFaturaDropzone';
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
import { prefersCompactReport } from '../../shared/export/prefersCompactReport';
import { STYLE } from '../../shared/export/workbook';
import type { CartaoResumo } from '../../types/cadastros';
import type { FaturaFilters, FaturaResumo, StatusFaturaCodigo } from '../../types/financeiro';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';
import { gerarCompetencias } from './faturas-competencias';
import { conferenciaFatura, textoConferencia } from './fatura-conferencia';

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

const competenciaOptions = gerarCompetencias();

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

/** Status da fatura no badge compartilhado: paga em verde, demais em alerta (CC-03). */
function FaturaStatusBadge({ codigo, nome }: { codigo: StatusFaturaCodigo; nome: string }) {
  return <StatusBadge label={nome} tone={codigo === 'PAGA' ? 'success' : 'warning'} />;
}

export function FaturasPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const origemContaCartao = searchParams.get('origem') === 'conta-cartao';

  const urlOverrides = useMemo(() => {
    const competencia = searchParams.get('competencia');
    const cartaoId = searchParams.get('cartaoId');
    return (competencia || cartaoId)
      ? { cartaoId: cartaoId || undefined, competencias: competencia ? [competencia] : undefined }
      : undefined;
  }, [searchParams]);

  const { filters, setFilters, clearFilters, isModified, activeCount } = usePersistedFilters(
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

  // Aberta pelo "Compartilhar" do sistema (share_target) ou pelo atalho "Importar fatura" do PWA.
  const veioCompartilhado = searchParams.has('compartilhado');
  const focarImportacao = searchParams.get('importar') === '1';
  const limparParametroCompartilhado = useCallback(() => {
    setSearchParams((atual) => {
      const next = new URLSearchParams(atual);
      next.delete('compartilhado');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const groupByCompetencia = useCallback((item: FaturaResumo) => formatMonthYearBR(item.competencia), []);

  const porCompetencia = data?.summary?.porCompetencia;
  const renderCompetenciaHeader = useCallback((key: string, items: FaturaResumo[]) => {
    // Total da competência vem do resumo do servidor (todas as páginas), não só das linhas visíveis.
    const resumoCompetencia = porCompetencia?.find((item) => item.chave === items[0]?.competencia);
    const total = resumoCompetencia?.valorTotal ?? items.reduce((s, i) => s + i.valorTotal, 0);
    const quantidade = resumoCompetencia?.quantidadeFaturas ?? items.length;
    const rotuloQtd = quantidade > items.length ? `${items.length} de ${quantidade} faturas` : `${quantidade} ${quantidade === 1 ? 'fatura' : 'faturas'}`;
    if (compacto) {
      const m = /^(\d{4})-(\d{2})/.exec(items[0]?.competencia ?? '');
      const mes = m ? `${MESES_CURTOS[Number(m[2]) - 1]} ${m[1]}` : key.toUpperCase();
      return (
        <h3 className="m-0 text-[11px] font-black tracking-widest text-on-surface-variant">
          {mes} · <span className="tracking-normal">{rotuloQtd} · {formatCurrencyBRL(total)}</span>
        </h3>
      );
    }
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
  }, [porCompetencia, compacto]);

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
      result.push(['Vencimento:', `${filters.dataVencimentoInicial ? formatDateBR(filters.dataVencimentoInicial) : '—'} a ${filters.dataVencimentoFinal ? formatDateBR(filters.dataVencimentoFinal) : '—'}`]);
    }
    if ((filters.competencias ?? []).length) result.push(['Competência:', (filters.competencias ?? []).map(formatMonthYearBR).join(', ')]);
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
    <ListPageShell
      actions={
        <div className="flex items-center gap-2">
          <ExportButton fetchPage={fetchPageTyped} filters={filters} columns={[]} filename="faturas" label="XLSX" onExport={handleXlsxExport} />
          <ExportButton fetchPage={fetchPageTyped} filters={filters} columns={[]} filename="faturas" label="PDF" onExport={(rows) => prefersCompactReport() ? handleMobileExport(rows) : handlePdfExport(rows)} />
        </div>
      }
      summaryColumns={4}
      summary={
        <>
          <div className="col-span-full">
            <ImportarFaturaDropzone
              receberCompartilhados={veioCompartilhado}
              onCompartilhadosLidos={limparParametroCompartilhado}
              focarAoAbrir={focarImportacao}
            />
          </div>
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
        <FilterCard onClear={isModified ? clearFilters : undefined} activeCount={activeCount}>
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

      <div className="bg-surface-container-low rounded-3xl overflow-clip border border-on-surface/5">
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
                  <span className="text-sm font-semibold text-on-surface">{formatMonthYearBR(String(value))}</span>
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
                    <span className="text-sm font-semibold text-on-surface">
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
              render: (value, record: FaturaResumo) => {
                // Com documento importado, o valor é o total do PDF; a soma lançada aparece como conferência.
                const conferencia = conferenciaFatura(record);
                return (
                  <span className="inline-flex flex-col items-end gap-0.5">
                    <span
                      className={`text-sm font-headline font-bold ${
                        record.statusCodigo === 'ABERTA' ? 'text-primary' : 'text-on-surface'
                      }`}
                    >
                      {formatCurrencyBRL(Number(value))}
                    </span>
                    {conferencia ? (
                      <span className="text-[11px] font-medium text-on-surface-variant" data-testid="fatura-conferencia">
                        {textoConferencia(conferencia)}
                      </span>
                    ) : null}
                  </span>
                );
              }
            },
            {
              title: 'Status',
              dataIndex: 'statusCodigo',
              key: 'statusCodigo',
              sorter: true,
              mobileRole: 'status',
              render: (_value, record: FaturaResumo) => (
                <FaturaStatusBadge codigo={record.statusCodigo} nome={record.statusNome} />
              )
            }
          ]}
          onRowClick={(record) => navigate(`/faturas/${record.id}`)}
          renderMobileCard={(record) => <FaturaMobileCard fatura={record} numeroFinal={cartoesById.get(record.cartaoId)?.numeroFinal} />}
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
