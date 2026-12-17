import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useCallback, useMemo, useState } from 'react';
import { BarraLote } from '../../components/data/BarraLote';
import { useSelecaoLote } from '../../components/data/useSelecaoLote';
import { LoteDialog } from '../../components/feedback/LoteDialog';
import { loteApi, type LoteResponse } from '../../services/http/lote-api';
import { avisarComDesfazer } from '../../shared/desfazer';
import { toTableSort } from '../../components/data/table-sort';
import { usePersistedFilters } from '../../hooks/usePersistedFilters';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircleFilled, PauseCircleOutlined, PlayCircleOutlined, SearchOutlined } from '@ant-design/icons';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { AppDataTable } from '../../components/data/AppDataTable';
import { ExportButton } from '../../components/data/ExportButton';
import { IconActionButton } from '../../components/data/IconActionButton';
import { DateInput } from '../../components/forms/DateInput';
import {
  FilterCard,
  FilterField,
  FilterInputWrapper,
  filterInputClass,
  ListPageShell,
  SelectFilter,
  SummaryCard
} from '../../components/layout';
import { financeiroApi } from '../../services/http/financeiro-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { pageScopeNote } from '../../shared/page-scope';
import { loadAllPages } from '../../shared/load-all-pages';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { STYLE } from '../../shared/export/workbook';
import { notify } from '../../store/notification-store';
import type { RecorrenciaFilters, RecorrenciaListItem, RecorrenciaListSummary } from '../../types/financeiro';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';

const defaultFilters: RecorrenciaFilters = {
  page: 1,
  pageSize: 20,
  search: '',
  ativa: undefined,
  tipo: undefined,
  dataReferenciaInicial: undefined,
  dataReferenciaFinal: undefined
};

const DEFAULT_SORT_BY = 'valorLiquido';
const DEFAULT_SORT_DIRECTION = 'Desc' as const;

const GRUPO_RECEITA = 'Receitas';
const GRUPO_DESPESA = 'Despesas';

const MESES_REC = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/**
 * Mês da próxima ocorrência (yyyy-mm) de uma recorrência mensal: o dia do mês (ou o n-ésimo dia útil,
 * aproximado pelo dia corrido) ainda por vir neste mês, senão o mês seguinte; nunca antes do início.
 */
export function mesProximaOcorrencia(item: { diaOrdemMensal?: number | null; dataInicio?: string | null; encerrada?: boolean | null }, hoje = new Date()): string {
  const inicio = item.dataInicio ? new Date(`${item.dataInicio.slice(0, 10)}T12:00:00`) : null;
  const base = inicio && inicio > hoje ? inicio : hoje;
  const dia = item.diaOrdemMensal ?? 1;
  let ano = base.getFullYear();
  let mes = base.getMonth();
  if (base.getDate() > dia) { mes += 1; if (mes > 11) { mes = 0; ano += 1; } }
  return `${ano}-${String(mes + 1).padStart(2, '0')}`;
}

function rotuloMesRec(chave: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(chave);
  return m ? `${MESES_REC[Number(m[2]) - 1]} ${m[1]}` : chave;
}

function grupoDaRecorrencia(item: RecorrenciaDisplayItem): string {
  return item.tipoFormatted === 'receita' ? GRUPO_RECEITA : GRUPO_DESPESA;
}

function RecorrenciaGrupoHeader({ grupo, items }: { grupo: string; items: RecorrenciaDisplayItem[] }) {
  const receita = grupo === GRUPO_RECEITA;
  const total = items.reduce((soma, item) => soma + item.valorLiquido, 0);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={`material-symbols-outlined text-lg ${receita ? 'text-primary' : 'text-error'}`}>
          {receita ? 'trending_up' : 'trending_down'}
        </span>
        <span className="text-sm font-bold text-on-surface">{grupo}</span>
        <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
          {items.length} {items.length === 1 ? 'recorrência' : 'recorrências'}
        </span>
      </div>
      <span className={`text-xs font-bold ${receita ? 'text-primary' : 'text-error'}`}>
        {receita ? '+' : '-'}{formatCurrencyBRL(total)}
      </span>
    </div>
  );
}

function ehReembolsoRecorrente(item: RecorrenciaListItem) {
  return item.contaOrigemTipo === 'ReembolsoRecorrente';
}

/** Reembolso recorrente abre a página dele (grupo); as demais, o detalhe da regra. */
function rotaDaRecorrencia(item: RecorrenciaListItem) {
  return ehReembolsoRecorrente(item) ? `/recorrencias/reembolso/${item.id}` : `/recorrencias/${item.id}`;
}

function tipoExport(item: RecorrenciaListItem) {
  return ehReembolsoRecorrente(item) ? 'Receita (reembolso)' : item.contaOrigemTipo === 'ContaReceber' ? 'Receita' : 'Despesa';
}

type RecorrenciaDisplayItem = RecorrenciaListItem & {
  tipoFormatted: 'receita' | 'despesa';
};

export function RecurrenceListPage() {
  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { filters, setFilters, clearFilters, isModified, activeCount } = usePersistedFilters('filters:recorrencias', defaultFilters);
  // PERF-02: texto espera a digitação parar; página e selects aplicam na hora.
  const debouncedFilters = useDebouncedFilters(filters);
  // Sem ordenação escolhida, a lista vem pelo valor (maior primeiro) dentro de cada grupo.
  const deferredFilters = useMemo<RecorrenciaFilters>(
    () =>
      debouncedFilters.sortBy
        ? debouncedFilters
        : { ...debouncedFilters, sortBy: DEFAULT_SORT_BY, sortDirection: DEFAULT_SORT_DIRECTION },
    [debouncedFilters]
  );
  const [actionLoadingId, setActionLoadingId] = useState<string>();

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['recorrencias', 'list', deferredFilters],
    queryFn: () => financeiroApi.recorrencias.listar(deferredFilters),
    // O modelo da recorrência muda ao editar uma ocorrência ("esta e as futuras") — pela tela ou pelo MCP:
    // ao abrir a tela, sempre rebusca em vez de mostrar o valor antigo do cache.
    staleTime: 0,
    refetchOnMount: 'always',
    placeholderData: (prev) => prev
  });

  // Os cards valem para todas as recorrências do filtro, não só para a página (BUG-20): a API
  // só devolve `valorTotal` misturando receitas e despesas, então o total por tipo/situação é
  // calculado com todas as páginas quando a lista não cabe em uma.
  const precisaTodasPaginas = !!data && data.totalItems > data.items.length;
  const { data: todasRecorrencias } = useQuery({
    queryKey: ['recorrencias', 'totais', { ...deferredFilters, page: undefined, pageSize: undefined }],
    queryFn: () => loadAllPages((page) => financeiroApi.recorrencias.listar({ ...deferredFilters, page, pageSize: 200 })),
    enabled: precisaTodasPaginas,
    staleTime: 0,
    refetchOnMount: 'always'
  });

  const errorMessage = error instanceof Error ? error.message : error ? 'Falha ao carregar recorrências.' : undefined;

  async function handleToggleAtiva(record: RecorrenciaDisplayItem) {
    setActionLoadingId(record.id);
    try {
      if (record.ativa) {
        await financeiroApi.recorrencias.pausar(record.id);
        notify('success', 'Recorrência pausada.');
      } else {
        await financeiroApi.recorrencias.retomar(record.id);
        notify('success', 'Recorrência retomada.');
      }
      await queryClient.invalidateQueries({ queryKey: ['recorrencias'] });
    } catch {
      notify('error', 'Falha ao alterar status da recorrência.');
    } finally {
      setActionLoadingId(undefined);
    }
  }

  const rotuloRecorrencia = useCallback((record: RecorrenciaDisplayItem) => record.descricao ?? 'recorrência', []);
  // Reembolso recorrente não é regra própria: pausar/excluir em lote vale para a despesa de origem.
  const { selection, itens: selecionadas, limpar } = useSelecaoLote<RecorrenciaDisplayItem>({
    getLabel: rotuloRecorrencia,
    isSelectable: (record) => !ehReembolsoRecorrente(record)
  });
  const [loteRecorrencia, setLoteRecorrencia] = useState<{ acao: 'pausar' | 'excluir'; alvos: RecorrenciaDisplayItem[] } | null>(null);

  function loteRecorrenciaConcluido(resultado: LoteResponse) {
    if (!loteRecorrencia) return;
    limpar();
    const recarregar = () => void queryClient.invalidateQueries();
    recarregar();
    if (resultado.ok === 0) return;
    const titulo = loteRecorrencia.acao === 'excluir'
      ? `${resultado.ok} recorrência(s) movida(s) para a lixeira, com as contas futuras em aberto.`
      : `${resultado.ok} recorrência(s) pausada(s).`;
    avisarComDesfazer(titulo, resultado.operacaoId, recarregar);
  }

  const recorrencias = useMemo(
    () =>
      (data?.items ?? []).map((item) => ({
        ...item,
        tipoFormatted: item.contaOrigemTipo === 'ContaPagar' ? ('despesa' as 'receita' | 'despesa') : 'receita'
      }))
        // Agrupa Receitas antes de Despesas mantendo, em cada grupo, a ordem vinda da API.
        .map((item, index) => ({ item, index }))
        .sort((a, b) =>
          a.item.tipoFormatted === b.item.tipoFormatted
            ? a.index - b.index
            : a.item.tipoFormatted === 'receita' ? -1 : 1
        )
        .map(({ item }) => item) satisfies RecorrenciaDisplayItem[],
    [data]
  );

  const resumo = useMemo(() => {
    const summary = data?.summary as RecorrenciaListSummary | undefined;
    const base: RecorrenciaListItem[] = precisaTodasPaginas && todasRecorrencias ? todasRecorrencias.items : recorrencias;
    // Só recorrências ativas compõem o valor mensal: pausadas e encerradas não geram contas.
    const vigentes = base.filter((item) => item.ativa && !item.encerrada);
    const valorReceitas = vigentes
      .filter((item) => item.contaOrigemTipo !== 'ContaPagar')
      .reduce((sum, item) => sum + item.valorLiquido, 0);
    const valorDespesas = vigentes
      .filter((item) => item.contaOrigemTipo === 'ContaPagar')
      .reduce((sum, item) => sum + item.valorLiquido, 0);
    return {
      valorReceitas,
      valorDespesas,
      countAtivas: vigentes.length,
      countPausadas: base.filter((item) => !item.ativa && !item.encerrada).length,
      // Enquanto todas as páginas não chegam (ou se a busca falhar), os cards valem para a página exibida.
      escopo: pageScopeNote(base.length, summary?.totalRegistros ?? data?.totalItems)
    };
  }, [data, recorrencias, precisaTodasPaginas, todasRecorrencias]);

  const richExportColumns: RichColumn<RecorrenciaListItem>[] = [
    { header: 'Descrição', value: (r) => r.descricao, cellStyle: STYLE.DATA_TEXT, width: 36 },
    { header: 'Tipo', value: tipoExport, cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Pessoa', value: (r) => r.pessoaNome, cellStyle: STYLE.DATA_TEXT, width: 22 },
    { header: 'Pagador', value: (r) => r.pessoaSecundariaNome ?? '', cellStyle: STYLE.DATA_TEXT, width: 20 },
    { header: 'Valor (R$)', value: (r) => r.valorLiquido, cellStyle: STYLE.DATA_CURRENCY, totalValue: (rows) => rows.reduce((s, r) => s + r.valorLiquido, 0), width: 14 },
    { header: 'Situação', value: (r) => r.encerrada ? 'Encerrada' : r.ativa ? 'Ativa' : 'Pausada', cellStyle: STYLE.DATA_TEXT, width: 10 },
    { header: 'Dia do mês', value: (r) => r.diaOrdemMensal, cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Início', value: (r) => formatDateBR(r.dataInicio), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Fim', value: (r) => r.dataFim ? formatDateBR(r.dataFim) : '', cellStyle: STYLE.DATA_TEXT, width: 12 },
  ];

  const printColumns: PrintColumn<RecorrenciaListItem>[] = [
    { header: 'Descrição', value: (r) => r.descricao },
    { header: 'Tipo', value: tipoExport },
    { header: 'Pessoa', value: (r) => r.pessoaNome },
    { header: 'Valor (R$)', value: (r) => formatCurrencyBRL(r.valorLiquido), align: 'right', totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + r.valorLiquido, 0)) },
    { header: 'Situação', value: (r) => r.encerrada ? 'Encerrada' : r.ativa ? 'Ativa' : 'Pausada' },
    { header: 'Início', value: (r) => formatDateBR(r.dataInicio) },
  ];

  function handleXlsxExport(rows: RecorrenciaListItem[]) {
    downloadRichExport({ title: 'Recorrências', filename: 'recorrencias', sheetName: 'Recorrências', columns: richExportColumns, rows, showTotals: true });
  }

  function handlePdfExport(rows: RecorrenciaListItem[]) {
    const totalReceitas = rows.filter((r) => r.contaOrigemTipo !== 'ContaPagar').reduce((s, r) => s + r.valorLiquido, 0);
    const totalDespesas = rows.filter((r) => r.contaOrigemTipo === 'ContaPagar').reduce((s, r) => s + r.valorLiquido, 0);
    openPrintReport({
      title: 'Recorrências',
      summary: [
        { label: 'Receitas mensais', value: formatCurrencyBRL(totalReceitas), type: 'pos' },
        { label: 'Despesas mensais', value: formatCurrencyBRL(totalDespesas), type: 'neg' },
      ],
      columns: printColumns, rows, showTotals: true,
    });
  }

  const fetchPageTyped = financeiroApi.recorrencias.listar as (f: RecorrenciaFilters) => Promise<{ items: RecorrenciaListItem[]; totalItems: number; totalPages: number }>;

  return (
    <ListPageShell
      actions={
        <div className="flex flex-wrap gap-2">
          {/* O horizonte (quantos meses à frente as contas são geradas) é configuração do espaço. */}
          <Button to="/familia" variant="ghost" icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">event_repeat</span>}>
            Contas futuras
          </Button>
          <ExportButton fetchPage={fetchPageTyped} filters={filters} columns={[]} filename="recorrencias" label="XLSX" onExport={handleXlsxExport} />
          <ExportButton fetchPage={fetchPageTyped} filters={filters} columns={[]} filename="recorrencias" label="PDF" onExport={handlePdfExport} />
        </div>
      }
      summary={
        <>
          <SummaryCard label="Receitas mensais" value={formatCurrencyBRL(resumo.valorReceitas)} accent="primary" footer={resumo.escopo} />
          <SummaryCard label="Despesas mensais" value={formatCurrencyBRL(resumo.valorDespesas)} accent="error" footer={resumo.escopo} />
          <SummaryCard label="Ativas" value={resumo.countAtivas} accent="primary" footer={resumo.escopo} />
          <SummaryCard label="Pausadas" value={resumo.countPausadas} accent="muted" footer={resumo.escopo} />
        </>
      }
      summaryColumns={4}
      filters={
        <FilterCard onClear={isModified ? clearFilters : undefined} activeCount={activeCount}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <FilterField label="Busca">
              <FilterInputWrapper icon={<SearchOutlined />}>
                <input
                  aria-label="Busca de recorrências"
                  placeholder="Buscar por descrição ou pessoa..."
                  value={filters.search ?? ''}
                  onChange={(e) => setFilters((f) => ({ ...f, page: 1, search: e.target.value }))}
                  className={filterInputClass}
                />
              </FilterInputWrapper>
            </FilterField>
            <FilterField label="Tipo">
              <SelectFilter
                ariaLabel="Tipo"
                options={[
                  { label: 'Todos', value: '' },
                  { label: 'Receita', value: 'Receber' },
                  { label: 'Despesa', value: 'Pagar' }
                ]}
                value={filters.tipo ?? ''}
                onChange={(next) => setFilters((f) => ({ ...f, page: 1, tipo: (next || undefined) as RecorrenciaFilters['tipo'] }))}
              />
            </FilterField>
            <FilterField label="Status">
              <SelectFilter
                ariaLabel="Status"
                options={[
                  { label: 'Todos', value: '' },
                  { label: 'Ativa', value: 'true' },
                  { label: 'Inativa (pausada ou encerrada)', value: 'false' }
                ]}
                value={filters.ativa === undefined ? '' : String(filters.ativa)}
                onChange={(next) => setFilters((f) => ({ ...f, page: 1, ativa: next === '' ? undefined : next === 'true' }))}
              />
            </FilterField>
            <FilterField label="Início de">
              <DateInput
                compact
                ariaLabel="Início de"
                value={filters.dataReferenciaInicial ?? ''}
                onChange={(value) => setFilters((f) => ({ ...f, page: 1, dataReferenciaInicial: value || undefined }))}
              />
            </FilterField>
            <FilterField label="Início até">
              <DateInput
                compact
                ariaLabel="Início até"
                value={filters.dataReferenciaFinal ?? ''}
                onChange={(value) => setFilters((f) => ({ ...f, page: 1, dataReferenciaFinal: value || undefined }))}
              />
            </FilterField>
          </div>
        </FilterCard>
      }
    >
      <AppDataTable
        rowKey="id"
        onRowClick={(record: RecorrenciaDisplayItem) => navigate(rotaDaRecorrencia(record))}
        loading={isFetching}
        errorMessage={errorMessage}
        emptyMessage="Nenhuma recorrência encontrada."
        onRetry={() => void refetch()}
        dataSource={recorrencias}
        selection={selection}
        // Celular: agrupada pelo mês da próxima ocorrência ("JAN 2027 · 3 · R$…"); desktop: receitas × despesas.
        groupBy={compacto ? (item: RecorrenciaDisplayItem) => mesProximaOcorrencia(item) : grupoDaRecorrencia}
        renderGroupHeader={compacto
          ? (mes, items) => {
              const saldo = items.reduce((soma, item) => soma + (item.tipoFormatted === 'receita' ? item.valorLiquido : -item.valorLiquido), 0);
              return (
                <h3 className="m-0 text-[11px] font-black tracking-widest text-on-surface-variant">
                  PRÓXIMAS EM {rotuloMesRec(mes)} · <span className="tracking-normal">{items.length} {items.length === 1 ? 'recorrência' : 'recorrências'} · <span className={saldo >= 0 ? 'text-primary' : 'text-error'}>{saldo >= 0 ? '+' : '−'}{formatCurrencyBRL(Math.abs(saldo))}</span></span>
                </h3>
              );
            }
          : (grupo, items) => <RecorrenciaGrupoHeader grupo={grupo} items={items} />}
        columns={[
          {
            title: 'Descrição',
            dataIndex: 'descricao',
            key: 'descricao',
            mobileRole: 'title',
            render: (value: string, record: RecorrenciaDisplayItem) => (
              <div>
                <div className="text-sm font-bold text-on-surface">{String(value)}</div>
                <div className="text-[11px] text-on-surface-variant">
                  {ehReembolsoRecorrente(record) ? 'Receita · reembolso recorrente' : record.tipoFormatted === 'receita' ? 'Receita' : 'Despesa'}
                  {record.reembolsoRecorrente ? (
                    <a
                      href={`/recorrencias/reembolso/${record.reembolsoRecorrente.grupoReembolsoId}`}
                      data-testid="link-reembolso-recorrente"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/recorrencias/reembolso/${record.reembolsoRecorrente!.grupoReembolsoId}`); }}
                      className="ml-1.5 font-semibold text-secondary underline-offset-2 hover:underline"
                    >
                      · com reembolso recorrente de {formatCurrencyBRL(record.reembolsoRecorrente.valorTotal)}
                    </a>
                  ) : null}
                  {ehReembolsoRecorrente(record) && record.recorrenciaDespesaId ? (
                    <a
                      href={`/recorrencias/${record.recorrenciaDespesaId}`}
                      data-testid="link-despesa-origem"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/recorrencias/${record.recorrenciaDespesaId}`); }}
                      className="ml-1.5 font-semibold text-secondary underline-offset-2 hover:underline"
                    >
                      · vinculado a {record.recorrenciaDespesaDescricao}
                    </a>
                  ) : null}
                </div>
              </div>
            )
          },
          {
            title: 'Pessoa',
            dataIndex: 'pessoaNome',
            key: 'pessoaNome',
            mobileRole: 'subtitle',
            render: (value: string, record: RecorrenciaDisplayItem) => (
              <span className="text-sm text-on-surface-variant">
                {String(value)}
                {record.semResponsavel ? (
                  <span
                    className="ml-2 inline-flex rounded-full bg-error/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-error"
                    title="O modelo desta recorrência não tem membro responsável: as próximas ocorrências nascem sem responsável. Edite uma ocorrência em aberto com 'esta e as futuras'."
                  >
                    Sem responsável
                  </span>
                ) : null}
              </span>
            )
          },
          {
            title: 'Valor',
            dataIndex: 'valorLiquido',
            key: 'valorLiquido',
            align: 'right',
            mobileRole: 'value',
            render: (value: number, record: RecorrenciaDisplayItem) => (
              <span className={`text-sm font-bold ${record.tipoFormatted === 'receita' ? 'text-primary' : 'text-error'}`}>
                {record.tipoFormatted === 'despesa' ? '- ' : '+ '}
                {formatCurrencyBRL(Number(value))}
              </span>
            )
          },
          {
            title: 'Dia',
            dataIndex: 'diaOrdemMensal',
            key: 'diaOrdemMensal',
            align: 'center',
            render: (value: number) => (
              <span className="text-sm text-on-surface">{value}º dia</span>
            )
          },
          {
            title: 'Início',
            dataIndex: 'dataInicio',
            key: 'dataInicio',
            mobileRole: 'date',
            render: (value: string) => (
              <span className="text-sm text-on-surface-variant">{formatDateBR(String(value))}</span>
            )
          },
          {
            title: 'Status',
            dataIndex: 'ativa',
            key: 'ativa',
            mobileRole: 'status',
            align: 'center',
            render: (value: boolean, record: RecorrenciaDisplayItem) =>
              value ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                  <CheckCircleFilled className="text-[10px]" /> Ativa
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-on-surface/[0.04] border border-on-surface/8 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                  <PauseCircleOutlined className="text-[10px]" /> {record.encerrada ? 'Encerrada' : 'Pausada'}
                </span>
              )
          },
          {
            title: 'Ações',
            key: 'acoes',
            width: 80,
            align: 'right',
            render: (_value, record: RecorrenciaDisplayItem) => (
              <div className="flex justify-end gap-1">
                {!record.encerrada && !ehReembolsoRecorrente(record) && <IconActionButton
                  label={record.ativa ? 'Pausar' : 'Retomar'}
                  icon={record.ativa ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
                  disabled={actionLoadingId === record.id || record.encerrada}
                  onClick={() => void handleToggleAtiva(record)}
                />}
              </div>
            )
          }
        ]}
        sort={toTableSort(deferredFilters.sortBy, deferredFilters.sortDirection)}
        onTableChange={(pagination, _f, sorter) => {
          const s = Array.isArray(sorter) ? sorter[0] : sorter;
          const sortKey =
            typeof s?.columnKey === 'string' ? s.columnKey : typeof s?.field === 'string' ? s.field : undefined;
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
          showTotal: (total, range) => `${range[0]}–${range[1]} de ${total} recorrências`
        }}
      />
      <BarraLote
        quantidade={selecionadas.length}
        rotulo="recorrências"
        onLimpar={limpar}
        acoes={[
          { key: 'pausar', label: 'Pausar', icon: 'stop', onClick: () => setLoteRecorrencia({ acao: 'pausar', alvos: selecionadas }) },
          { key: 'excluir', label: 'Excluir', icon: 'delete', variant: 'danger', onClick: () => setLoteRecorrencia({ acao: 'excluir', alvos: selecionadas }) }
        ]}
      />
      <LoteDialog
        open={loteRecorrencia !== null && loteRecorrencia.alvos.length > 0}
        titulo={loteRecorrencia?.acao === 'excluir' ? 'Excluir recorrências' : 'Pausar recorrências'}
        acao={loteRecorrencia?.acao === 'excluir' ? 'Excluir' : 'Pausar'}
        confirmVariant={loteRecorrencia?.acao === 'excluir' ? 'danger' : 'primary'}
        rotulos={(loteRecorrencia?.alvos ?? []).map(rotuloRecorrencia)}
        executar={(simular) => loteApi.executar('recorrencias', (loteRecorrencia?.alvos ?? []).map((alvo) => ({ acao: loteRecorrencia!.acao, id: alvo.id })), { simular })}
        onClose={() => setLoteRecorrencia(null)}
        onConcluido={loteRecorrenciaConcluido}
      />
    </ListPageShell>
  );
}

export default RecurrenceListPage;
