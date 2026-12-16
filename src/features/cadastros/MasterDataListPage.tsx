import { useCallback, useState } from 'react';
import { toTableSort } from '../../components/data/table-sort';
import { usePersistedFilters } from '../../hooks/usePersistedFilters';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircleOutlined,
  EditOutlined,
  EyeOutlined,
  FileAddOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  SearchOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { ExportButton } from '../../components/data/ExportButton';
import { IconActionButton } from '../../components/data/IconActionButton';
import { ListSummaryCards } from '../../components/data/ListSummaryCards';
import { estimateActionsColumnWidth } from './master-data-list-helpers';
import { Button } from '../../components/ui/Button';
import {
  FilterCard,
  FilterField,
  FilterInputWrapper,
  filterInputClass,
  ListPageShell,
  MultiSelectFilter
} from '../../components/layout';
import type { MasterDataModuleConfig, RowAction, SelectOption } from './module-config';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { getApiErrorMessage } from '../../services/http/api-error';
import { notify } from '../../store/notification-store';
import { BarraLote } from '../../components/data/BarraLote';
import { useSelecaoLote } from '../../components/data/useSelecaoLote';
import { LoteDialog } from '../../components/feedback/LoteDialog';
import { loteApi, type LoteResponse } from '../../services/http/lote-api';
import { avisarComDesfazer } from '../../shared/desfazer';
import type { AcaoLoteConfig } from './module-config';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';

function asMultiValue(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string | boolean | number => ['string', 'boolean', 'number'].includes(typeof item))
      .map(String);
  }

  if (typeof value === 'string' && value.length > 0) {
    return [value];
  }

  if (typeof value === 'boolean' || typeof value === 'number') {
    return [String(value)];
  }

  return [];
}

function resolveFilterValue(filter: { kind: 'text' | 'select' | 'multiselect'; options?: SelectOption[] }, selected: string[]) {
  if (selected.length === 0) {
    return undefined;
  }

  const values = selected.map((value) => filter.options?.find((option) => String(option.value) === value)?.value ?? value);

  if (values.every((value) => typeof value === 'boolean')) {
    return values.length === 1 ? values[0] : undefined;
  }

  if (filter.kind === 'select') {
    return values[0];
  }

  return values;
}

function resolveActionIcon<TSummary>(action: RowAction<TSummary>, record: TSummary) {
  if (typeof action.icon === 'function') {
    return action.icon(record);
  }

  if (action.icon) {
    return action.icon;
  }

  if (action.key === 'editar') {
    return <EditOutlined />;
  }

  if (action.key === 'toggle-status') {
    const label = typeof action.label === 'function' ? action.label(record) : action.label;
    return label === 'Ativar' ? <PlayCircleOutlined /> : <PauseCircleOutlined />;
  }

  if (action.key === 'gerar-conta-pagar') {
    return <FileAddOutlined />;
  }

  if (action.key === 'ver-conta-pagar') {
    return <EyeOutlined />;
  }

  return action.danger ? <PauseCircleOutlined /> : <CheckCircleOutlined />;
}

function buildColumns<TSummary extends { id: string }>(
  baseColumns: TableColumnsType<TSummary>,
  rowActions: RowAction<TSummary>[] | undefined,
  onAction: (action: RowAction<TSummary>, record: TSummary) => void,
  actionsColumnWidth?: number
) {
  if (!rowActions?.length) {
    return baseColumns;
  }

  return [
    ...baseColumns,
    {
      title: 'Ações',
      key: 'acoes',
      fixed: 'right' as const,
      align: 'right' as const,
      width: actionsColumnWidth ?? estimateActionsColumnWidth(rowActions),
      render: (_value: unknown, record: TSummary) => (
        <div className="flex flex-wrap items-center justify-end gap-1">
          {rowActions
            .filter((action) => action.isVisible?.(record) ?? true)
            .map((action) => {
              const label = typeof action.label === 'function' ? action.label(record) : action.label;
              const disabled = action.disabled?.(record) ?? false;
              if (action.render) {
                return <span key={action.key} onClick={(e) => e.stopPropagation()}>{action.render(record)}</span>;
              }
              const icon = resolveActionIcon(action, record);

              if (action.href && !disabled) {
                return <IconActionButton key={action.key} label={label} icon={icon} href={action.href(record)} />;
              }

              return (
                <IconActionButton
                  key={action.key}
                  label={label}
                  icon={icon}
                  danger={action.danger}
                  disabled={disabled}
                  onClick={() => onAction(action, record)}
                />
              );
            })}
        </div>
      )
    }
  ] satisfies TableColumnsType<TSummary>;
}

export function MasterDataListPage({
  config
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config: MasterDataModuleConfig<any, any, any, any>;
}) {
  const navigate = useNavigate();
  const { filters, setFilters: setFiltersRaw, clearFilters, isModified, activeCount } = usePersistedFilters(
    `filters:${config.key}`,
    config.defaultFilters as Record<string, unknown>
  );
  // PERF-02: texto espera a digitação parar; página e selects aplicam na hora.
  const deferredFilters = useDebouncedFilters(filters);

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: [config.key, 'list', deferredFilters],
    queryFn: () => config.list(deferredFilters),
    staleTime: 30_000,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[0] === config.key ? prev : undefined)
  });

  const errorMessage = error instanceof Error ? error.message : error ? 'Falha ao carregar os dados.' : undefined;

  const reload = async () => { await refetch(); };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type AnyRowAction = RowAction<any>;
  const [pendingAction, setPendingAction] = useState<{ action: AnyRowAction; record: { id: string } } | null>(null);
  const [runningAction, setRunningAction] = useState(false);

  async function runAction(action: AnyRowAction, record: { id: string }) {
    const label = typeof action.label === 'function' ? action.label(record) : action.label;
    setRunningAction(true);
    try {
      const operacaoId = await action.onClick?.(record);
      await reload();
      if (action.successMessage) avisarComDesfazer(action.successMessage, operacaoId || null, () => void reload());
    } catch (err) {
      // Ex.: inativar conta bancária em uso → 4xx com o motivo; antes virava rejeição não tratada.
      notify('error', `Não foi possível concluir "${label}"`, getApiErrorMessage(err));
    } finally {
      setRunningAction(false);
      setPendingAction(null);
    }
  }

  function handleAction(action: AnyRowAction, record: { id: string }) {
    if (runningAction) return;
    if (action.confirm?.(record)) {
      setPendingAction({ action, record });
      return;
    }
    void runAction(action, record);
  }

  const lote = config.lote;
  const rotuloDaLinha = useCallback((record: { id: string; nome?: string | null; descricao?: string | null }) => record.nome ?? record.descricao ?? 'registro', []);
  const { selection, itens: selecionadas, limpar } = useSelecaoLote<{ id: string; nome?: string | null; descricao?: string | null }>({ getLabel: rotuloDaLinha });
  const [acaoLote, setAcaoLote] = useState<AcaoLoteConfig | null>(null);
  const [alvosLote, setAlvosLote] = useState<Array<{ id: string; nome?: string | null; descricao?: string | null }>>([]);

  function abrirLote(acao: AcaoLoteConfig) {
    setAlvosLote(selecionadas);
    setAcaoLote(acao);
  }

  function loteConcluido(resultado: LoteResponse) {
    if (!acaoLote) return;
    limpar();
    void reload();
    if (resultado.ok > 0) avisarComDesfazer(`${resultado.ok} ${acaoLote.sucesso}.`, resultado.operacaoId, () => void reload());
  }

  const pendingConfirm = pendingAction ? pendingAction.action.confirm?.(pendingAction.record) ?? null : null;

  // A linha clicável abre a edição: a ação "editar" sai da coluna de ações.
  const acaoAbrir = config.rowActions?.find((action) => action.key === 'editar' && action.href);
  const columns = buildColumns(
    config.columns,
    config.rowActions?.filter((action) => action !== acaoAbrir),
    handleAction,
    acaoAbrir ? undefined : config.actionsColumnWidth
  );

  return (
    <ListPageShell
      actions={
        <>
          {config.headerExtra}
          {config.exportColumns && config.exportColumns.length > 0 && (
            <ExportButton
              fetchPage={config.list}
              filters={filters}
              columns={config.exportColumns}
              filename={config.key}
            />
          )}
          <Button onClick={() => navigate(`${config.routeBase}/novo`)} icon={<PlusOutlined aria-hidden />}>
            {config.createLabel ?? 'Novo cadastro'}
          </Button>
        </>
      }
      filters={
        config.filters.length > 0 ? (
        <FilterCard onClear={isModified ? clearFilters : undefined} activeCount={activeCount}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {config.filters.map((filter) => (
              <FilterField key={filter.name} label={filter.label}>
                {filter.kind === 'text' ? (
                  <FilterInputWrapper icon={<SearchOutlined />}>
                    <input
                      placeholder={filter.placeholder ?? filter.label}
                      value={String((filters as Record<string, unknown>)[filter.name] ?? '')}
                      onChange={(event) =>
                        setFiltersRaw({ ...filters, page: 1, [filter.name]: event.target.value })
                      }
                      className={filterInputClass}
                    />
                  </FilterInputWrapper>
                ) : filter.kind === 'multiselect' || filter.kind === 'select' ? (
                  <MultiSelectFilter
                    ariaLabel={filter.label}
                    placeholder={filter.placeholder ?? 'Todos'}
                    options={(filter.options as SelectOption[]).map((opt) => ({
                      label: opt.label,
                      value: String(opt.value ?? '')
                    }))}
                    value={asMultiValue((filters as Record<string, unknown>)[filter.name])}
                    onChange={(next) =>
                      setFiltersRaw({ ...filters, page: 1, [filter.name]: resolveFilterValue(filter, next) })
                    }
                  />
                ) : null}
              </FilterField>
            ))}
          </div>
        </FilterCard>
        ) : undefined
      }
    >
      {config.buildSummaryItems && data?.summary ? <ListSummaryCards items={config.buildSummaryItems(data.summary)} /> : null}

      <div className="bg-surface-container-low rounded-3xl overflow-clip border border-on-surface/5">
        <AppDataTable
          columns={columns}
          onRowClick={acaoAbrir?.href ? (record) => navigate(acaoAbrir.href!(record)) : undefined}
          selection={lote ? selection : undefined}
          dataSource={data?.items ?? []}
          rowKey="id"
          loading={isFetching}
          errorMessage={errorMessage}
          emptyMessage={config.emptyMessage}
          emptyDescription={config.emptyDescription}
          emptyAction={{ label: config.createLabel ?? 'Novo cadastro', to: `${config.routeBase}/novo` }}
          onRetry={reload}
          sort={toTableSort(filters.sortBy as string | undefined, filters.sortDirection as string | undefined)}
          onTableChange={(pagination, _f, sorter) => {
            const s = Array.isArray(sorter) ? sorter[0] : sorter;
            setFiltersRaw({
              ...filters,
              page: pagination.current ?? filters.page,
              pageSize: pagination.pageSize ?? filters.pageSize,
              sortBy: s?.field ?? undefined,
              sortDirection: s?.order === 'ascend' ? 'Asc' : s?.order === 'descend' ? 'Desc' : undefined
            });
          }}
          pagination={{
            current: data?.page ?? (filters.page as number),
            pageSize: data?.pageSize ?? (filters.pageSize as number),
            total: data?.totalItems ?? 0,
            showSizeChanger: true
          }}
        />
      </div>
      {lote ? (
        <>
          <BarraLote
            quantidade={selecionadas.length}
            rotulo={config.title}
            onLimpar={limpar}
            acoes={lote.acoes.map((acao) => ({
              key: acao.acao,
              label: acao.label,
              icon: acao.icon,
              variant: acao.danger ? 'danger' : 'secondary',
              onClick: () => abrirLote(acao)
            }))}
          />
          <LoteDialog
            open={acaoLote !== null && alvosLote.length > 0}
            titulo={acaoLote ? `${acaoLote.label}: ${alvosLote.length} ${alvosLote.length === 1 ? 'item' : 'itens'}` : ''}
            acao={acaoLote?.label ?? ''}
            confirmVariant={acaoLote?.danger ? 'danger' : 'primary'}
            rotulos={alvosLote.map(rotuloDaLinha)}
            executar={(simular) => loteApi.executar(lote.recurso, alvosLote.map((alvo) => ({ acao: acaoLote!.acao, id: alvo.id })), { simular })}
            onClose={() => setAcaoLote(null)}
            onConcluido={loteConcluido}
          />
        </>
      ) : null}
      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        body={pendingConfirm?.body ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        confirmVariant="danger"
        icon="warning"
        loading={runningAction}
        onClose={() => { if (!runningAction) setPendingAction(null); }}
        onConfirm={() => { if (pendingAction) void runAction(pendingAction.action, pendingAction.record); }}
      />
    </ListPageShell>
  );
}
