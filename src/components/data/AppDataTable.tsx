import './table-layout.css';
import { resolveColumnLayout, tableMinimumWidth, type ColumnLayout } from './table-layout';
import type React from 'react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { PageState } from '../states/PageState';
import { EmptyState, type EmptyStateAction } from '../states/EmptyState';
import { CardActions } from './CardActions';
import { SelectableMobileItem, SelectionContextBar, useBackButtonExit } from './MobileSelection';
import { groupByDay } from './mobile-day-groups';
import { ChevronIcon } from '../layout/filter-icons';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';

type DataIndexKey = string | number;
type DataIndexPath = readonly DataIndexKey[];
type SortOrder = 'ascend' | 'descend' | undefined;

export type TablePaginationConfig = {
  current?: number;
  defaultPageSize?: number;
  pageSize?: number;
  total?: number;
  showSizeChanger?: boolean;
  pageSizeOptions?: Array<string | number>;
  /** Densidade das linhas no desktop: `small` é compacta; o padrão mantém o espaçamento confortável. */
  size?: 'small' | 'middle';
  showTotal?: (total: number, range: [number, number]) => ReactNode;
  onChange?: (page: number, pageSize: number) => void;
};

export type AppTableSorter<T extends object> = {
  field?: string;
  columnKey?: string;
  order?: SortOrder;
  column?: AppDataColumn<T>;
};

export type AppTableSort = { field?: string; order?: SortOrder };

export type AppTableChange<T extends object> = (
  pagination: TablePaginationConfig,
  filters: Record<string, unknown>,
  sorter: AppTableSorter<T>
) => void;

export type AppDataColumn<T extends object> = {
  title: ReactNode;
  dataIndex?: DataIndexKey | DataIndexPath;
  key?: string;
  width?: number | string;
  layout?: ColumnLayout;
  align?: 'left' | 'center' | 'right';
  fixed?: 'left' | 'right';
  sorter?: boolean | ((left: T, right: T) => number);
  className?: string;
  children?: AppDataColumn<T>[];
  /**
   * Papel no layout compacto (mobile). Colunas sem este campo aparecem na
   * faixa de detalhes secundários. Use 'hidden' para ocultar completamente.
   */
  mobileRole?: 'date' | 'title' | 'subtitle' | 'value' | 'status' | 'hidden';
  /**
   * Some da tabela de desktop quando a área da tabela tem menos que esta largura (px). Serve para
   * colunas secundárias darem espaço às demais (e às ações) sem rolagem horizontal; o layout
   * compacto (cards) continua mostrando a coluna.
   */
  hideBelow?: number;
  // O valor é tipado dinamicamente conforme o `dataIndex` da coluna (contrato igual ao
  // ColumnType do Ant Design); `unknown` quebraria todos os callbacks `render` existentes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  render?: (value: any, record: T, index: number) => ReactNode;
};

export type TableColumnsType<T extends object> = AppDataColumn<T>[];

/**
 * Seleção múltipla de linhas (S3). O estado é de quem usa a tabela: as chaves selecionadas podem
 * incluir linhas de outras páginas. Linhas não selecionáveis ficam sem caixa.
 */
export type AppTableSelection<T extends object> = {
  selectedKeys: ReadonlySet<string>;
  onChange: (keys: Set<string>, records: T[]) => void;
  isSelectable?: (record: T) => boolean;
  /** Nome da linha para o rótulo acessível da caixa ("Selecionar Aluguel"). */
  getLabel?: (record: T) => string;
  /** Limpa toda a seleção (inclusive de outras páginas); usado pelo "Cancelar" do modo de seleção no celular. */
  onClear?: () => void;
};

/** Contexto entregue ao `renderMobileCard`. */
export type AppMobileCardContext = {
  /** Sempre vazio: no celular a seleção é por toque longo (mantido por compatibilidade). */
  checkbox: ReactNode;
  selected: boolean;
  selectionMode: boolean;
  /** Alterna a seleção do item (para o item "Selecionar" do menu ⋯); ausente se o item não é selecionável. */
  onToggleSelect?: () => void;
  /** A lista não está agrupada por dia: o card mostra a data pequena na linha de apoio. */
  showDate: boolean;
};

/** Agrupamento por dia dos cards no celular, com cabeçalho fixo ("SEX, 20 DEZ"). */
export type AppMobileDayGroups<T> = {
  getDate: (record: T) => string | null | undefined;
  /** Agrupar só quando a ordenação é por essa data (ex.: Padrão/vencimento). */
  enabled: boolean;
  /** Item vencido: o cabeçalho do dia fica em vermelho. */
  isOverdue?: (record: T) => boolean;
  /** Conteúdo à direita do cabeçalho do dia (ex.: total do dia no Extrato). */
  renderHeaderExtra?: (items: T[]) => ReactNode;
};

const SELECTION_COLUMN_WIDTH = 40;

type AppDataTableProps<T extends object> = {
  columns: TableColumnsType<T>;
  ariaLabel?: string;
  dataSource: T[];
  rowKey: keyof T | ((record: T) => string);
  pagination?: false | TablePaginationConfig;
  loading?: boolean;
  errorMessage?: string;
  emptyMessage?: string;
  /** Orientação do estado vazio (o que fazer para começar). */
  emptyDescription?: ReactNode;
  /** Ícone Material Symbols do estado vazio. */
  emptyIcon?: string;
  /** Ação primária do estado vazio (ex.: "Nova pessoa"). */
  emptyAction?: EmptyStateAction;
  onRetry?: () => void;
  onTableChange?: AppTableChange<T>;
  /**
   * Ordenação em vigor, controlada por quem guarda os filtros (R2-FE-04). Com ela o cabeçalho
   * mostra a seta certa depois de sair e voltar, e a troca de página não apaga a ordenação.
   * Sem a prop a tabela guarda a ordenação internamente.
   */
  sort?: AppTableSort;
  onRowClick?: (record: T) => void;
  rowClassName?: (record: T) => string;
  size?: 'small' | 'middle' | 'large';
  groupBy?: (record: T) => string;
  renderGroupHeader?: (groupKey: string, items: T[]) => ReactNode;
  selection?: AppTableSelection<T>;
  /**
   * Lista plana (estilo extrato) no lugar dos cards no celular: grupos com cabeçalho fixo e
   * linhas separadas por divisórias. Sem ela o layout compacto usa os cards por `mobileRole`.
   */
  mobileList?: AppMobileList<T>;
  /**
   * Conteúdo próprio do card no celular (no lugar do layout por `mobileRole`). A tabela continua
   * cuidando do card em si: clique/teclado abrindo a linha, destaque da seleção e a caixa de seleção
   * (entregue em `checkbox`, já com alvo de 44 px).
   */
  renderMobileCard?: (record: T, context: AppMobileCardContext) => ReactNode;
  mobileDayGroups?: AppMobileDayGroups<T>;
  /**
   * Filtro rápido (ex.: um ComboBox) na barra da tabela. No celular divide a linha com "Ordenar por",
   * lado a lado; no desktop fica numa faixa acima do cabeçalho.
   */
  toolbar?: ReactNode;
};

export type AppMobileList<T> = {
  groupBy?: (record: T) => string;
  renderGroupHeader?: (groupKey: string, items: T[]) => ReactNode;
  renderItem: (record: T) => ReactNode;
};

const alignClass = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right'
};

// Com `onTableChange` a ordenação é do servidor (o clique só emite a intenção). Sem ele a
// tabela ordena as próprias linhas, o que exige um `sorter` em função ou um `dataIndex`.
function isSortableColumn<T extends object>(column: AppDataColumn<T>, serverSide = true) {
  const key = String(column.key ?? column.dataIndex ?? '');
  if (column.sorter === false || key === 'acoes' || key === 'actions') {
    return false;
  }

  return serverSide || typeof column.sorter === 'function' || column.dataIndex !== undefined;
}

const textCollator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

function isEmptySortValue(value: unknown) {
  return value === null || value === undefined || value === '';
}

function compareSortValues(left: unknown, right: unknown) {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }

  if (typeof left === 'boolean' && typeof right === 'boolean') {
    return Number(left) - Number(right);
  }

  if (left instanceof Date && right instanceof Date) {
    return left.getTime() - right.getTime();
  }

  return textCollator.compare(String(left), String(right));
}

function readColumnValue<T extends object>(record: T, dataIndex: DataIndexKey | DataIndexPath | undefined) {
  if (!dataIndex) {
    return undefined;
  }

  if (Array.isArray(dataIndex)) {
    return dataIndex.reduce<unknown>((current, key) => {
      if (current === null || current === undefined || typeof current !== 'object') {
        return undefined;
      }

      return (current as Record<DataIndexKey, unknown>)[key];
    }, record);
  }

  return (record as Record<DataIndexKey, unknown>)[dataIndex as DataIndexKey];
}

function getRowKey<T extends object>(rowKey: AppDataTableProps<T>['rowKey'], record: T) {
  if (typeof rowKey === 'function') {
    return rowKey(record);
  }

  return String(record[rowKey]);
}

function getFlatColumns<T extends object>(columns: TableColumnsType<T>): TableColumnsType<T> {
  return columns.flatMap((column) => (column.children?.length ? getFlatColumns(column.children) : [column]));
}

function useTableContainerWidth(element: HTMLDivElement | null) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    setWidth(element.getBoundingClientRect().width);
    const observer = new ResizeObserver(entries => setWidth(entries[0]?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return width;
}

/**
 * O cabeçalho só pode grudar no topo da página quando nenhum ancestral rola ou recorta com
 * `overflow: hidden/auto/scroll`: esse ancestral vira a referência do `sticky` e o `top` (a altura
 * do header do shell) empurrava o cabeçalho para baixo, por cima da primeira linha.
 * `overflow: clip` não cria contêiner de rolagem e não atrapalha.
 */
function hasScrollingAncestor(element: HTMLElement | null) {
  if (typeof window === 'undefined') return false;
  for (let node = element?.parentElement ?? null; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (/(hidden|auto|scroll)/.test(`${style.overflowX} ${style.overflowY}`)) return true;
  }
  return false;
}

function rowKeyHandler(action: () => void) {
  return (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };
}

function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      data-testid="data-table-skeleton"
      aria-busy="true"
      className="overflow-hidden rounded-3xl border border-on-surface/5 bg-surface-container-low p-4"
    >
      <span className="sr-only">Carregando registros…</span>
      <div className="space-y-3" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-4">
            <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-on-surface/5" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-2/5 animate-pulse rounded bg-on-surface/10" />
              <div className="h-3 w-1/4 animate-pulse rounded bg-on-surface/5" />
            </div>
            <div className="h-4 w-20 animate-pulse rounded bg-on-surface/10" />
          </div>
        ))}
      </div>
    </div>
  );
}

function getColumnKey<T extends object>(column: AppDataColumn<T>) {
  return String(column.key ?? column.dataIndex ?? '');
}

function renderHeaderTitle<T extends object>(column: AppDataColumn<T>) {
  const columnKey = getColumnKey(column);

  if (['acoes', 'actions'].includes(columnKey) && typeof column.title === 'string') {
    const title = column.title.trim();
    return <span className="normal-case tracking-normal">{title.charAt(0).toUpperCase() + title.slice(1).toLowerCase()}</span>;
  }

  return column.title;
}

function isActionColumn<T extends object>(column: AppDataColumn<T>) {
  return ['acoes', 'actions'].includes(getColumnKey(column));
}

function getSortField<T extends object>(column: AppDataColumn<T>) {
  if (column.dataIndex !== undefined && !Array.isArray(column.dataIndex)) {
    return String(column.dataIndex);
  }

  const columnKey = getColumnKey(column);
  return columnKey.length > 0 ? columnKey : undefined;
}

// Com ordenação controlada (feita no servidor) não existe estado "sem ordenação":
// o servidor sempre aplica uma ordem padrão, então o ciclo alterna asc/desc.
function nextSortOrder(current: SortOrder | undefined, controlled: boolean): SortOrder {
  if (current === 'ascend') {
    return 'descend';
  }

  if (current === 'descend') {
    return controlled ? 'ascend' : undefined;
  }

  return 'ascend';
}

function formatRange(current: number, pageSize: number, total: number): [number, number] {
  if (total === 0) {
    return [0, 0];
  }

  const start = (current - 1) * pageSize + 1;
  const end = Math.min(current * pageSize, total);
  return [start, end];
}

function renderSortIcon(active: boolean, order?: SortOrder) {
  const iconClass = active && order ? 'text-primary' : 'text-on-surface-variant/40';
  const path =
    order === 'ascend'
      ? 'M8 3.25 3.75 7.5h8.5L8 3.25Z'
      : order === 'descend'
        ? 'M8 12.75 12.25 8.5h-8.5L8 12.75Z'
        : 'M8 2.75 4.5 6.25h7L8 2.75Zm0 10.5 3.5-3.5h-7L8 13.25Z';

  return (
    <span className={`inline-flex h-3.5 w-3.5 items-center justify-center ${iconClass}`} aria-hidden>
      <svg viewBox="0 0 16 16" className="block h-3.5 w-3.5" fill="currentColor">
        <path d={path} />
      </svg>
    </span>
  );
}

const MONTH_SHORT_BR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function parseMobileDate(value: unknown): { day: string; month: string } | null {
  if (!value || typeof value !== 'string') return null;
  let date: Date | null = null;

  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    const parts = value.substring(0, 10).split('-');
    date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  } else if (/^\d{2}\/\d{2}\/\d{4}/.test(value)) {
    const parts = value.split('/');
    date = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
  }

  if (!date || isNaN(date.getTime())) return null;
  return { day: String(date.getDate()).padStart(2, '0'), month: MONTH_SHORT_BR[date.getMonth()] };
}

function renderCell<T extends object>(column: AppDataColumn<T>, record: T, index: number) {
  const value = readColumnValue(record, column.dataIndex);
  const content = column.render ? column.render(value, record, index) : value;

  if (content === null || content === undefined || content === '') {
    return <span className="text-on-surface-variant">-</span>;
  }

  return content as ReactNode;
}

function PaginationControls({
  pagination,
  onChange
}: {
  pagination: TablePaginationConfig;
  onChange?: (pagination: TablePaginationConfig) => void;
}) {
  const current = Math.max(1, pagination.current ?? 1);
  const pageSize = Math.max(1, pagination.pageSize ?? pagination.defaultPageSize ?? 20);
  const total = Math.max(0, pagination.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const range = formatRange(current, pageSize, total);
  const [pageSizeOpen, setPageSizeOpen] = useState(false);
  const pageSizeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pageSizeOpen) {
      return undefined;
    }

    function handleClickOutside(event: MouseEvent) {
      if (pageSizeMenuRef.current && !pageSizeMenuRef.current.contains(event.target as Node)) {
        setPageSizeOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [pageSizeOpen]);

  function changePage(page: number, nextPageSize = pageSize) {
    const normalizedPage = Math.min(Math.max(1, page), Math.max(1, Math.ceil(total / nextPageSize)));
    pagination.onChange?.(normalizedPage, nextPageSize);
    onChange?.({ ...pagination, current: normalizedPage, pageSize: nextPageSize });
  }

  return (
    <div className="flex flex-col gap-3 border-t border-on-surface/5 bg-surface-container-low px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-xs font-semibold text-on-surface-variant">
        {pagination.showTotal ? pagination.showTotal(total, range) : `${range[0]}-${range[1]} de ${total} registros`}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {pagination.showSizeChanger !== false ? (
          <div ref={pageSizeMenuRef} className="relative">
            <button
              type="button"
              aria-label="Registros por página"
              aria-expanded={pageSizeOpen}
              onClick={() => setPageSizeOpen((currentOpen) => !currentOpen)}
              className="grid h-10 min-w-32 grid-cols-[1fr_auto] items-center gap-3 rounded-xl border border-on-surface/10 bg-surface-container px-3 text-xs font-semibold leading-none text-on-surface transition-colors hover:border-primary/40 hover:bg-surface-container-high focus:outline-none focus-visible:border-primary/60"
            >
              <span className="flex items-center leading-none">{pageSize} / página</span>
              <span className="flex h-4 w-4 items-center justify-center self-center text-on-surface-variant leading-none">
                <ChevronIcon />
              </span>
            </button>

            {pageSizeOpen ? (
              <div className="absolute bottom-full left-0 z-30 mb-1 w-full overflow-hidden rounded-2xl border border-on-surface/10 bg-surface-container-high p-1 shadow-xl">
                {(pagination.pageSizeOptions ?? ['20', '50', '100']).map((option) => {
                  const optionValue = Number(option);
                  const active = optionValue === pageSize;
                  return (
                    <button
                      key={String(option)}
                      type="button"
                      onClick={() => {
                        setPageSizeOpen(false);
                        changePage(1, optionValue);
                      }}
                      className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-primary/20 hover:text-primary ${
                        active ? 'bg-primary/20 text-primary' : 'text-on-surface'
                      }`}
                    >
                      {option} / página
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          disabled={current <= 1}
          onClick={() => changePage(current - 1)}
          className="h-10 rounded-xl border border-primary/40 bg-primary/15 px-4 text-xs font-bold text-primary transition-colors hover:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="min-w-12 text-center text-xs font-bold text-on-surface">
          {current} / {totalPages}
        </span>
        <button
          type="button"
          disabled={current >= totalPages}
          onClick={() => changePage(current + 1)}
          className="h-10 rounded-xl border border-primary/40 bg-primary/15 px-4 text-xs font-bold text-primary transition-colors hover:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Próxima
        </button>
      </div>
    </div>
  );
}

/** Mobile (PROD-11/UX-M-16): "Carregar mais" no lugar de Anterior/Próxima, sem quebrar linha. */
function LoadMoreControls({
  pagination,
  shown,
  onChange,
  loading,
}: {
  pagination: TablePaginationConfig;
  shown: number;
  onChange: (pagination: TablePaginationConfig) => void;
  loading: boolean;
}) {
  const current = Math.max(1, pagination.current ?? 1);
  const pageSize = Math.max(1, pagination.pageSize ?? pagination.defaultPageSize ?? 20);
  const total = Math.max(0, pagination.total ?? 0);
  const hasMore = current * pageSize < total;

  return (
    <div className="flex flex-col items-center gap-2 border-t border-on-surface/5 bg-surface-container-low px-4 py-4">
      <p className="text-xs font-semibold text-on-surface-variant">{`${Math.min(shown, total)} de ${total}`}</p>
      {hasMore ? (
        <Button
          type="button"
          variant="secondary"
          loading={loading}
          className="w-full"
          onClick={() => {
            pagination.onChange?.(current + 1, pageSize);
            onChange({ ...pagination, current: current + 1, pageSize });
          }}
        >
          Carregar mais
        </Button>
      ) : null}
    </div>
  );
}

export function AppDataTable<T extends object>({
  columns,
  ariaLabel,
  dataSource: rawDataSource,
  rowKey,
  pagination = false,
  loading = false,
  errorMessage,
  emptyMessage = 'Nenhum registro encontrado.',
  emptyDescription,
  emptyIcon = 'database',
  emptyAction,
  onRetry,
  onTableChange,
  sort,
  onRowClick,
  rowClassName,
  groupBy,
  renderGroupHeader,
  selection,
  mobileList,
  renderMobileCard,
  mobileDayGroups,
  toolbar,
  size = 'middle',
}: AppDataTableProps<T>) {
  // Respiro lateral encolhe com a largura da tabela (cqi de `.listing-table`): em ~960 px as colunas
  // de Contas a pagar/receber cabem sem rolagem e sem quebrar títulos no meio da palavra.
  const cellPadding = size === 'small' ? 'px-[clamp(8px,0.75cqi,12px)] py-2' : 'px-[clamp(8px,1cqi,16px)] py-4';
  const headerPadding = size === 'small' ? 'px-[clamp(8px,0.75cqi,12px)] py-2' : 'px-[clamp(8px,1cqi,16px)] py-3';
  const flatColumns = useMemo(() => getFlatColumns(columns), [columns]);
  const [tableElement, setTableElement] = useState<HTMLDivElement | null>(null);
  const compactViewport = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const containerWidth = useTableContainerWidth(tableElement);
  const compactLayout = compactViewport || (containerWidth > 0 && containerWidth < 768);
  const tableColumns = useMemo(
    () => flatColumns.filter((column) => !(column.hideBelow && containerWidth > 0 && containerWidth < column.hideBelow)),
    [flatColumns, containerWidth]
  );
  const minimumWidth = tableMinimumWidth(tableColumns) + (selection ? SELECTION_COLUMN_WIDTH : 0);
  // Sem rolagem horizontal o cabeçalho pode grudar no topo da página (PROD-05); com ela, o
  // contêiner de rolagem impede o sticky, então ele só vale quando a tabela cabe.
  const fitsWithoutScroll = containerWidth > 0 && containerWidth >= minimumWidth;
  const stickyHeader = fitsWithoutScroll && !hasScrollingAncestor(tableElement);
  const [internalSort, setSortState] = useState<{ columnKey?: string; order?: SortOrder }>({});
  const sortState = useMemo(() => {
    if (!sort) return internalSort;
    if (!sort.field || !sort.order) return {};
    const column = flatColumns.find((item) => getSortField(item) === sort.field) ?? flatColumns.find((item) => getColumnKey(item) === sort.field);
    return column ? { columnKey: getColumnKey(column), order: sort.order } : {};
  }, [sort, internalSort, flatColumns]);

  const serverSideSort = Boolean(onTableChange);
  const loadMoreMode = compactLayout && pagination !== false;
  const currentPage = pagination === false ? 1 : Math.max(1, pagination.current ?? 1);

  // Páginas já carregadas no modo "Carregar mais" (ajuste de estado durante o render, sem efeito).
  const [loaded, setLoaded] = useState<{ source: T[] | null; page: number; pages: Record<number, T[]> }>({ source: null, page: 0, pages: {} });
  const bothEmpty = rawDataSource.length === 0 && loaded.source?.length === 0;
  if (loadMoreMode && loaded.source !== rawDataSource && !loading && !bothEmpty) {
    // A mesma página chegou de novo (invalidação depois de liquidar, por exemplo): as páginas
    // anteriores guardadas aqui ficaram velhas e são descartadas (R2-FE-05).
    const refetchedSamePage = loaded.source !== null && loaded.page === currentPage && currentPage > 1;
    setLoaded({
      source: rawDataSource,
      page: currentPage,
      pages: currentPage === 1 ? { 1: rawDataSource } : refetchedSamePage ? { [currentPage]: rawDataSource } : { ...loaded.pages, [currentPage]: rawDataSource },
    });
  }
  // Sem as páginas anteriores (voltou para a lista numa página adiante, ou elas foram descartadas)
  // o "Carregar mais" não tem como mostrá-las: recomeça da primeira (R2-FE-05).
  const missingEarlierPages = loadMoreMode && !loading && currentPage > 1 && loaded.source === rawDataSource
    && Array.from({ length: currentPage - 1 }, (_, index) => index + 1).some((page) => !loaded.pages[page]);
  useEffect(() => {
    if (!missingEarlierPages || !pagination) return;
    const pageSize = Math.max(1, pagination.pageSize ?? pagination.defaultPageSize ?? 20);
    pagination.onChange?.(1, pageSize);
    emitChange({ ...pagination, current: 1, pageSize }, currentSorter());
    // Só reage à falta das páginas; paginação e ordenação são lidas no momento do disparo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingEarlierPages]);
  const accumulatedData = useMemo(() => {
    if (!loadMoreMode) return rawDataSource;
    const pages: T[] = [];
    for (let page = 1; page <= currentPage; page += 1) {
      const items = page === currentPage && loaded.source !== rawDataSource ? rawDataSource : loaded.pages[page];
      if (!items) return rawDataSource;
      pages.push(...items);
    }
    return pages;
  }, [loadMoreMode, rawDataSource, currentPage, loaded]);

  const sortedData = useMemo(() => {
    if (serverSideSort || !sortState.order) return accumulatedData;
    const column = flatColumns.find((item) => getColumnKey(item) === sortState.columnKey);
    if (!column || !isSortableColumn(column, false)) return accumulatedData;

    const direction = sortState.order === 'descend' ? -1 : 1;
    const sorter = column.sorter;
    return [...accumulatedData].sort((left, right) => {
      if (typeof sorter === 'function') return direction * sorter(left, right);
      const leftValue = readColumnValue(left, column.dataIndex);
      const rightValue = readColumnValue(right, column.dataIndex);
      // Vazios ficam sempre no fim, em qualquer direção.
      if (isEmptySortValue(leftValue) || isEmptySortValue(rightValue)) {
        return Number(isEmptySortValue(leftValue)) - Number(isEmptySortValue(rightValue));
      }
      return direction * compareSortValues(leftValue, rightValue);
    });
  }, [accumulatedData, flatColumns, serverSideSort, sortState]);
  const dataSource = sortedData;

  const groups = useMemo(() => {
    if (!groupBy) return null;
    const map = new Map<string, T[]>();
    for (const item of dataSource) {
      const key = groupBy(item);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries()).map(([key, items]) => ({ key, items }));
  }, [groupBy, dataSource]);

  const mobileGroupBy = mobileList?.groupBy;
  const mobileGroups = useMemo(() => {
    if (!mobileGroupBy) return null;
    const map = new Map<string, T[]>();
    for (const item of dataSource) {
      const key = mobileGroupBy(item);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries()).map(([key, items]) => ({ key, items }));
  }, [mobileGroupBy, dataSource]);

  // Celular: sem caixas; toque longo liga o modo de seleção, que dura enquanto houver itens marcados.
  const selectionMode = Boolean(compactLayout && selection && selection.selectedKeys.size > 0);

  function clearSelection() {
    if (!selection) return;
    if (selection.onClear) selection.onClear();
    else selection.onChange(new Set(), dataSource.filter((record) => selection.selectedKeys.has(getRowKey(rowKey, record))));
  }

  useBackButtonExit(selectionMode, clearSelection);

  // Primeira carga: skeleton. Nas seguintes a tabela fica, com aria-busy (UX-W-11).
  if (loading && dataSource.length === 0) {
    return <TableSkeleton />;
  }

  if (errorMessage) {
    return (
      <div className="flex flex-col gap-4 p-5">
        <PageState state="error" title="Falha ao carregar dados" subtitle={errorMessage} />
        {onRetry ? (
          <Button onClick={onRetry} type="button" className="self-start">
            Tentar novamente
          </Button>
        ) : null}
      </div>
    );
  }

  if (dataSource.length === 0) {
    return (
      <EmptyState testId="data-table-empty" title={emptyMessage} description={emptyDescription} icon={emptyIcon} action={emptyAction} />
    );
  }

  function emitChange(nextPagination: TablePaginationConfig, sorter: AppTableSorter<T>) {
    onTableChange?.(nextPagination, {}, sorter);
  }

  function currentSorter(): AppTableSorter<T> {
    const column = flatColumns.find((item) => getColumnKey(item) === sortState.columnKey);
    // Controlada: devolve o que veio dos filtros, mesmo que nenhuma coluna visível corresponda.
    if (sort) return { field: sort.order ? sort.field : undefined, columnKey: sortState.columnKey, order: sort.field ? sort.order : undefined, column };
    return {
      field: sortState.order && column ? getSortField(column) : undefined,
      columnKey: sortState.order ? sortState.columnKey : undefined,
      order: sortState.order,
      column
    };
  }

  function handleSort(column: AppDataColumn<T>) {
    if (!isSortableColumn(column, serverSideSort)) {
      return;
    }

    const columnKey = getColumnKey(column);
    const order = nextSortOrder(sortState.columnKey === columnKey ? sortState.order : undefined, sort !== undefined);
    const nextSort = { columnKey: order ? columnKey : undefined, order };
    setSortState(nextSort);

    emitChange(
      pagination === false ? {} : { ...pagination, current: 1 },
      {
        field: order ? getSortField(column) : undefined,
        columnKey: order ? columnKey : undefined,
        order,
        column
      }
    );
  }

  function handleMobileSort(value: string) {
    const [columnKey, order] = value.split(':') as [string, SortOrder];
    const column = flatColumns.find((item) => getColumnKey(item) === columnKey);
    const nextOrder = column ? order : undefined;
    setSortState({ columnKey: nextOrder ? columnKey : undefined, order: nextOrder });
    emitChange(pagination === false ? {} : { ...pagination, current: 1 }, {
      field: nextOrder && column ? getSortField(column) : undefined,
      columnKey: nextOrder ? columnKey : undefined,
      order: nextOrder,
      column,
    });
  }

  const sortableColumns = flatColumns.filter((column) => isSortableColumn(column, serverSideSort) && typeof column.title === 'string');

  const selectableRecords = selection ? dataSource.filter((record) => selection.isSelectable?.(record) ?? true) : [];
  const selectedOnPage = selection ? selectableRecords.filter((record) => selection.selectedKeys.has(getRowKey(rowKey, record))) : [];
  const allSelected = selectableRecords.length > 0 && selectedOnPage.length === selectableRecords.length;
  const someSelected = selectedOnPage.length > 0 && !allSelected;

  function toggleRecord(record: T, checked: boolean) {
    if (!selection) return;
    const next = new Set(selection.selectedKeys);
    const key = getRowKey(rowKey, record);
    if (checked) next.add(key); else next.delete(key);
    selection.onChange(next, [record]);
  }

  function toggleAll(checked: boolean) {
    if (!selection) return;
    const next = new Set(selection.selectedKeys);
    for (const record of selectableRecords) {
      const key = getRowKey(rowKey, record);
      if (checked) next.add(key); else next.delete(key);
    }
    selection.onChange(next, selectableRecords);
  }

  function renderSelectAll(id?: string) {
    return (
      <input
        id={id}
        type="checkbox"
        aria-label="Selecionar todas as linhas desta página"
        checked={allSelected}
        disabled={selectableRecords.length === 0}
        ref={(element) => { if (element) element.indeterminate = someSelected; }}
        onChange={(event) => toggleAll(event.target.checked)}
        className="h-4 w-4 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
    );
  }

  /**
   * Caixa da linha num alvo de 44 px (no desktop, com ponteiro fino, 32 px para a coluna ficar
   * compacta); o clique não vale como clique na linha.
   */
  function renderRowCheckbox(record: T) {
    if (!selection || !(selection.isSelectable?.(record) ?? true)) return null;
    const label = selection.getLabel?.(record);
    return (
      <label
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-on-surface/5 lg:h-8 lg:w-8 lg:rounded-lg"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <input
          type="checkbox"
          aria-label={label ? `Selecionar ${label}` : 'Selecionar linha'}
          checked={selection.selectedKeys.has(getRowKey(rowKey, record))}
          onChange={(event) => toggleRecord(record, event.target.checked)}
          className="h-4 w-4 cursor-pointer accent-primary"
        />
      </label>
    );
  }

  function isSelected(record: T) {
    return Boolean(selection?.selectedKeys.has(getRowKey(rowKey, record)));
  }

  function canSelect(record: T) {
    return Boolean(selection && (selection.isSelectable?.(record) ?? true));
  }

  /** Props do item selecionável por toque longo (cards e linhas do celular). */
  function mobileItemProps(record: T) {
    return {
      selectable: canSelect(record),
      selected: isSelected(record),
      selectionMode,
      label: selection?.getLabel?.(record),
      onToggle: () => toggleRecord(record, !isSelected(record)),
      onOpen: onRowClick ? () => onRowClick(record) : undefined,
    };
  }

  function rowInteraction(record: T) {
    if (!onRowClick) return {};
    return {
      onClick: () => onRowClick(record),
      onKeyDown: rowKeyHandler(() => onRowClick(record)),
      tabIndex: 0,
    };
  }

  function renderDesktopRow(record: T, rowIndex: number) {
    return (
      <tr
        key={getRowKey(rowKey, record)}
        {...rowInteraction(record)}
        className={`group border-b border-on-surface/5 last:border-b-0 transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${onRowClick ? 'cursor-pointer' : ''} ${isSelected(record) ? 'bg-primary/8' : ''} ${rowClassName?.(record) ?? ''}`}
      >
        {selection ? (
          <td className="px-0 py-1 align-middle [&>label]:mx-auto" onClick={(event) => event.stopPropagation()}>
            {renderRowCheckbox(record)}
          </td>
        ) : null}
        {tableColumns.map((column) => (
          <td
            key={getColumnKey(column)}
            data-layout={resolveColumnLayout(column).role}
            // Ação da linha (liquidar, estornar...) não pode valer também como clique na linha (R2-FE-01).
            onClick={onRowClick && isActionColumn(column) ? (event) => event.stopPropagation() : undefined}
            // Texto quebra linha dentro da coluna (a utility venceria a regra de table-layout.css e o
            // conteúdo invadia a coluna vizinha); datas, valores e status seguem numa linha só.
            className={`${['text', 'compact'].includes(resolveColumnLayout(column).role) ? 'whitespace-normal break-words' : 'whitespace-nowrap'} ${cellPadding} text-sm text-on-surface ${alignClass[column.align ?? 'left']} ${
              column.fixed === 'right' ? 'sticky right-0 z-10 bg-surface-container-low shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.25)] group-hover:bg-surface-container' : ''
            } ${column.className ?? ''}`}
          >
            {renderCell(column, record, rowIndex)}
          </td>
        ))}
      </tr>
    );
  }

  function handlePaginationChange(nextPagination: TablePaginationConfig) {
    emitChange(nextPagination, currentSorter());
  }

  return (
    <div
      ref={setTableElement}
      role={ariaLabel ? 'region' : undefined}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      data-testid="data-table"
      className={`listing-table relative overflow-clip rounded-3xl border border-on-surface/5 bg-surface-container-low transition-opacity ${loading ? 'opacity-60' : ''}`}
    >
      {toolbar && !(compactLayout && sortableColumns.length > 0) ? (
        <div className="flex items-center gap-2 border-b border-on-surface/5 px-3 py-2 [&>*]:min-w-0 [&>*]:max-w-xs [&>*]:flex-1">{toolbar}</div>
      ) : null}
      {compactLayout && sortableColumns.length > 0 ? (
        <div className="flex items-center gap-2 border-b border-on-surface/5 px-3 py-2">
          {toolbar ? <div className="min-w-0 flex-1">{toolbar}</div> : null}
          <label htmlFor={`${ariaLabel ?? 'tabela'}-ordenar`} className={toolbar ? 'sr-only' : 'shrink-0 text-xs font-semibold text-on-surface-variant'}>
            Ordenar por
          </label>
          <select
            id={`${ariaLabel ?? 'tabela'}-ordenar`}
            aria-label="Ordenar por"
            value={sortState.order && sortState.columnKey ? `${sortState.columnKey}:${sortState.order}` : ''}
            onChange={(event) => handleMobileSort(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-control border border-on-surface/10 bg-surface-container px-3 text-sm text-on-surface"
          >
            <option value="">Padrão</option>
            {sortableColumns.flatMap((column) => [
              <option key={`${getColumnKey(column)}:ascend`} value={`${getColumnKey(column)}:ascend`}>{`${String(column.title)} (crescente)`}</option>,
              <option key={`${getColumnKey(column)}:descend`} value={`${getColumnKey(column)}:descend`}>{`${String(column.title)} (decrescente)`}</option>,
            ])}
          </select>
        </div>
      ) : null}
      {selectionMode && selection ? (
        <SelectionContextBar
          count={selection.selectedKeys.size}
          allSelected={allSelected}
          canSelectAll={selectableRecords.length > 0}
          onSelectAll={() => toggleAll(true)}
          onCancel={clearSelection}
        />
      ) : null}
      {compactLayout && mobileList ? (() => {
        const renderRows = (items: T[]) => (
          <ul className="m-0 list-none divide-y divide-on-surface/5 p-0">
            {items.map((record) => (
              <SelectableMobileItem
                as="li"
                key={getRowKey(rowKey, record)}
                {...mobileItemProps(record)}
                className={`flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${onRowClick ? 'active:bg-on-surface/5 hover:bg-on-surface/3' : ''} ${rowClassName?.(record) ?? ''}`}
              >
                {mobileList.renderItem(record)}
              </SelectableMobileItem>
            ))}
          </ul>
        );
        return mobileGroups ? (
          <div>
            {mobileGroups.map((group) => (
              <section key={group.key} aria-label={group.key}>
                <div className="sticky top-(--shell-header-h) z-10 border-y border-on-surface/5 bg-surface-container px-4 py-1.5 first:border-t-0">
                  {mobileList.renderGroupHeader ? mobileList.renderGroupHeader(group.key, group.items) : group.key}
                </div>
                {renderRows(group.items)}
              </section>
            ))}
          </div>
        ) : renderRows(dataSource);
      })() : compactLayout ? (() => {
        const actionCols = flatColumns.filter((col) => isActionColumn(col) && col.mobileRole !== 'hidden');
        const dateCol = flatColumns.find((col) => col.mobileRole === 'date');
        const titleCol = flatColumns.find((col) => col.mobileRole === 'title');
        const subtitleCols = flatColumns.filter((col) => col.mobileRole === 'subtitle');
        const valueCol = flatColumns.find((col) => col.mobileRole === 'value');
        const statusCol = flatColumns.find((col) => col.mobileRole === 'status');
        const detailCols = flatColumns.filter((col) => !isActionColumn(col) && !col.mobileRole);
        const hasRoles = !!(dateCol ?? titleCol ?? valueCol ?? statusCol ?? subtitleCols.length);

        const dayGrouped = Boolean(renderMobileCard && mobileDayGroups?.enabled && !groups);

        function renderMobileRecord(record: T, rowIndex: number) {
              if (renderMobileCard) {
                const props = mobileItemProps(record);
                return (
                  <SelectableMobileItem
                    key={getRowKey(rowKey, record)}
                    {...props}
                    className={`rounded-2xl border bg-surface-container px-3 py-2.5 transition-colors hover:bg-surface-container-high ${props.selected ? '' : 'border-on-surface/5'} ${rowClassName?.(record) ?? ''}`}
                  >
                    {renderMobileCard(record, {
                      checkbox: null,
                      selected: props.selected,
                      selectionMode,
                      onToggleSelect: props.selectable ? props.onToggle : undefined,
                      showDate: !dayGrouped,
                    })}
                  </SelectableMobileItem>
                );
              }
              if (!hasRoles) {
                // Fallback: layout genérico por campo
                const dataCols = flatColumns.filter((col) => !isActionColumn(col));
                return (
                  <SelectableMobileItem
                    key={getRowKey(rowKey, record)}
                    {...mobileItemProps(record)}
                    className={`rounded-2xl border border-on-surface/5 bg-surface-container p-4 ${onRowClick ? 'transition-colors hover:bg-surface-container-high' : ''} ${rowClassName?.(record) ?? ''}`}
                  >
                    <div className="space-y-3">
                      {dataCols.map((col) => (
                        <div key={getColumnKey(col)} className="grid gap-1">
                          <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{col.title}</span>
                          <div className="text-sm font-semibold text-on-surface">{renderCell(col, record, rowIndex)}</div>
                        </div>
                      ))}
                    </div>
                    {actionCols.length && !selectionMode ? (
                      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-on-surface/5 pt-3" onClick={(event) => event.stopPropagation()}>
                        {actionCols.map((col) => (
                          <div key={getColumnKey(col)} className="flex min-h-[44px] min-w-[44px] items-center justify-center">
                            {renderCell(col, record, rowIndex)}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </SelectableMobileItem>
                );
              }

              // Layout híbrido A+C: data à esquerda, título+subtítulo no centro, valor+status à direita
              const dateRaw = dateCol ? readColumnValue(record, dateCol.dataIndex) : undefined;
              const parsedDate = parseMobileDate(dateRaw);

              // Sem overflow-hidden no card: o menu "⋯" das ações (CardActions) abre por cima dos cards
              // seguintes e seria cortado; textos longos já quebram em `.listing-table article`.
              return (
                <SelectableMobileItem
                  key={getRowKey(rowKey, record)}
                  {...mobileItemProps(record)}
                  className={`rounded-2xl border bg-surface-container px-3 py-3 transition-colors hover:bg-surface-container-high ${isSelected(record) ? '' : 'border-on-surface/5'} ${rowClassName?.(record) ?? ''}`}
                >
                  <div className="flex items-start gap-2">
                    {/* Bloco de data à esquerda */}
                    {dateCol ? (
                      parsedDate ? (
                        <div className="flex w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-surface-container-high py-2">
                          <span className="block text-base font-black leading-none text-on-surface">{parsedDate.day}</span>
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-on-surface-variant">{parsedDate.month}</span>
                        </div>
                      ) : (
                        <div className="flex w-11 shrink-0 items-center justify-center rounded-xl bg-surface-container-high px-1 py-2">
                          <div className="text-xs font-bold leading-tight text-on-surface-variant">{renderCell(dateCol, record, rowIndex)}</div>
                        </div>
                      )
                    ) : null}

                    {/* Centro: título e subtítulos */}
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      {titleCol ? (
                        <div className="overflow-hidden text-sm font-bold leading-snug text-on-surface">
                          {renderCell(titleCol, record, rowIndex)}
                        </div>
                      ) : null}
                      {subtitleCols.map((col) => (
                        <div key={getColumnKey(col)} className="overflow-hidden text-xs leading-snug text-on-surface-variant">
                          {renderCell(col, record, rowIndex)}
                        </div>
                      ))}
                    </div>

                    {/* Direita: valor e status */}
                    {(valueCol ?? statusCol) ? (
                      // Largura limitada: um valor com linha de apoio longa ("pago · restante") não pode
                      // espremer o título até sumir.
                      <div className="flex max-w-[48%] shrink-0 flex-col items-end gap-1">
                        {valueCol ? <div className="text-sm font-bold">{renderCell(valueCol, record, rowIndex)}</div> : null}
                        {statusCol ? <div>{renderCell(statusCol, record, rowIndex)}</div> : null}
                      </div>
                    ) : null}
                  </div>

                  {/* Faixa de detalhes + ações na mesma linha */}
                  {(detailCols.length > 0 || (actionCols.length > 0 && !selectionMode)) ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-on-surface/5 pt-2">
                      <div className="flex min-w-[160px] flex-1 flex-wrap gap-x-3 gap-y-0.5">
                        {detailCols.map((col) => (
                          <span key={getColumnKey(col)} className="flex items-baseline gap-1 text-xs text-on-surface-variant">
                            <span className="shrink-0 whitespace-nowrap text-[9px] font-black uppercase tracking-widest">{col.title}:</span>
                            {renderCell(col, record, rowIndex)}
                          </span>
                        ))}
                      </div>
                      {actionCols.length > 0 && !selectionMode ? (
                        <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
                          <CardActions>
                            {actionCols.map((col) => (
                              <div key={getColumnKey(col)} className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-2">
                                {renderCell(col, record, rowIndex)}
                              </div>
                            ))}
                          </CardActions>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </SelectableMobileItem>
              );
            }

        if (dayGrouped && mobileDayGroups) {
          const hoje = new Date().toISOString().slice(0, 10);
          return (
            <div className="pb-3">
              {groupByDay(dataSource, mobileDayGroups.getDate).map((group, groupIndex) => {
                const atrasado = group.key < hoje && group.items.some((item) => mobileDayGroups.isOverdue?.(item));
                return (
                  <section key={`${group.key}-${groupIndex}`} aria-label={group.label} data-testid="mobile-day-group">
                    <h3 className={`sticky ${selectionMode ? 'top-[calc(var(--shell-header-h)+3.5rem)]' : 'top-(--shell-header-h)'} z-10 m-0 flex items-center gap-1.5 bg-surface-container-low/95 px-4 pb-1 pt-3 text-[11px] font-black tracking-widest backdrop-blur ${atrasado ? 'text-error' : 'text-on-surface-variant'}`}>
                      {atrasado ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-error" /> : null}
                      {group.label}
                      {atrasado ? <span className="sr-only"> (vencido)</span> : null}
                      {mobileDayGroups.renderHeaderExtra ? <span className="ml-auto tracking-normal">{mobileDayGroups.renderHeaderExtra(group.items)}</span> : null}
                    </h3>
                    <div className="grid gap-2 px-3">
                      {group.items.map((record, rowIndex) => renderMobileRecord(record, rowIndex))}
                    </div>
                  </section>
                );
              })}
            </div>
          );
        }

        return (
          <div className="grid gap-2 p-3">
            {groups
              ? groups.map((group) => (
                  <div key={group.key}>
                    {renderGroupHeader ? (
                      <div className="mb-1 mt-2 first:mt-0 rounded-xl bg-surface-container px-3 py-2">
                        {renderGroupHeader(group.key, group.items)}
                      </div>
                    ) : (
                      <div className="mb-1 mt-2 first:mt-0 px-1 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                        {group.key}
                      </div>
                    )}
                    <div className="grid gap-2">
                      {group.items.map((record, rowIndex) => renderMobileRecord(record, rowIndex))}
                    </div>
                  </div>
                ))
              : dataSource.map((record, rowIndex) => renderMobileRecord(record, rowIndex))}
          </div>
        );
      })() : (
        <div className={fitsWithoutScroll ? '' : 'overflow-x-auto'}>
          <table aria-label={ariaLabel} className="w-full border-collapse" style={{ tableLayout: 'fixed', minWidth: minimumWidth }}>
            <colgroup>{selection ? <col style={{ width: SELECTION_COLUMN_WIDTH }} /> : null}{tableColumns.map(column => <col key={getColumnKey(column)} style={{ width: resolveColumnLayout(column).width }} />)}</colgroup>
            <thead className={`bg-surface-container ${stickyHeader ? 'sticky top-(--shell-header-h) z-20' : ''}`}>
              <tr>
                {selection ? (
                  <th scope="col" className="border-b border-on-surface/5 bg-surface-container px-0 text-center">
                    <span className="flex h-8 w-full items-center justify-center">{renderSelectAll()}</span>
                  </th>
                ) : null}
                {tableColumns.map((column) => {
                  const columnKey = getColumnKey(column);
                  const sortable = isSortableColumn(column, serverSideSort);
                  const active = sortState.columnKey === columnKey;
                  const width = typeof column.width === 'number' ? `${column.width}px` : column.width;
                  return (
                    <th
                      key={columnKey}
                      scope="col"
                      aria-sort={sortable ? (active && sortState.order ? (sortState.order === 'ascend' ? 'ascending' : 'descending') : 'none') : undefined}
                      data-layout={resolveColumnLayout(column).role}
                      style={
                        isActionColumn(column)
                          ? { ...(width ? { width } : undefined), textTransform: 'none', letterSpacing: '0' }
                          : width
                            ? { width }
                            : undefined
                      }
                      onClick={sortable ? () => handleSort(column) : undefined}
                      className={`whitespace-nowrap border-b border-on-surface/5 ${headerPadding} text-[10px] font-black uppercase tracking-widest text-on-surface-variant ${
                        alignClass[isActionColumn(column) ? 'center' : column.align ?? 'left']
                      } ${sortable ? 'cursor-pointer' : ''} ${isActionColumn(column) ? 'tracking-normal' : ''} ${
                        column.fixed === 'right' ? 'sticky right-0 z-10 bg-surface-container' : ''
                      } ${fitsWithoutScroll ? 'bg-surface-container' : ''}`}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleSort(column);
                          }}
                          className={`inline-flex w-full items-center gap-1 ${
                            isActionColumn(column)
                              ? 'justify-center'
                              : column.align === 'right'
                                ? 'justify-end'
                                : column.align === 'center'
                                  ? 'justify-center'
                                  : 'justify-start'
                          } transition-colors hover:text-primary`}
                        >
                          <span>{renderHeaderTitle(column)}</span>
                          {renderSortIcon(active, sortState.order)}
                        </button>
                      ) : (
                        renderHeaderTitle(column)
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {groups
                ? groups.flatMap((group) => [
                    <tr key={`__group__${group.key}`} className="border-b border-on-surface/5 bg-surface-container/40">
                      <td colSpan={tableColumns.length + (selection ? 1 : 0)} className="px-4 py-2">
                        {renderGroupHeader
                          ? renderGroupHeader(group.key, group.items)
                          : <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{group.key}</span>}
                      </td>
                    </tr>,
                    ...group.items.map((record, rowIndex) => renderDesktopRow(record, rowIndex)),
                  ])
                : dataSource.map((record, rowIndex) => renderDesktopRow(record, rowIndex))}
            </tbody>
          </table>
        </div>
      )}

      {pagination !== false ? (
        loadMoreMode ? (
          <LoadMoreControls pagination={pagination} shown={dataSource.length} loading={loading} onChange={handlePaginationChange} />
        ) : (
          <PaginationControls pagination={pagination} onChange={handlePaginationChange} />
        )
      ) : null}
    </div>
  );
}
