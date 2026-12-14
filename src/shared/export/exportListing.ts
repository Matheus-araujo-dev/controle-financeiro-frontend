import { createCsvBlob, createXlsxBlob, downloadBlob, type WorkbookCell } from './workbook';
import { todayIso } from '../date';
import { fetchPageRange } from '../load-all-pages';
import { notify } from '../../store/notification-store';

/**
 * Página de resultados paginados — estrutural para servir tanto PagedResult quanto PagedCadastro.
 */
export type PagedLike<T> = {
  items: T[];
  totalItems: number;
  totalPages: number;
};

export type PageQuery = {
  page: number;
  pageSize: number;
};

/** Definição de uma coluna exportável: cabeçalho + extrator de valor da linha. */
export type ExportColumn<T> = {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
};

export type ExportFormat = 'xlsx' | 'csv';

/**
 * Busca TODAS as páginas do dataset aplicando os filtros atuais.
 * Itera a paginação até reunir todos os itens (respeita totalItems/totalPages),
 * com teto de segurança para não travar em datasets gigantes.
 */
export async function fetchAllRows<T, F extends PageQuery>(
  fetchPage: (filters: F) => Promise<PagedLike<T>>,
  filters: F,
  options?: { pageSize?: number; maxRows?: number }
): Promise<T[]> {
  const pageSize = options?.pageSize ?? 200;
  const maxRows = options?.maxRows ?? 50000;
  const first = await fetchPage({ ...filters, page: 1, pageSize });
  const rows: T[] = [...first.items];
  // O servidor pode devolver menos itens por página do que o pedido: vale o tamanho real.
  const effectivePageSize = first.items.length;
  const wanted = Math.min(first.totalItems, maxRows);

  if (effectivePageSize > 0 && rows.length < wanted && first.totalPages > 1) {
    const lastPage = Math.min(first.totalPages, Math.ceil(wanted / effectivePageSize));
    const rest = await fetchPageRange(2, lastPage, (page) => fetchPage({ ...filters, page, pageSize }));
    for (const result of rest) {
      if (result.items.length === 0) break;
      rows.push(...result.items);
    }
  }

  if (first.totalItems > maxRows) {
    notify(
      'warning',
      'Exportação limitada',
      `O arquivo traz as primeiras ${maxRows.toLocaleString('pt-BR')} de ${first.totalItems.toLocaleString('pt-BR')} linhas. Refine os filtros para exportar o restante.`
    );
  }

  return rows.slice(0, maxRows);
}

/** Gera e dispara o download de um arquivo XLSX/CSV a partir das linhas + colunas. */
export function downloadRows<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  filename: string,
  format: ExportFormat = 'xlsx'
): void {
  const table: WorkbookCell[][] = [
    columns.map((column) => column.header),
    ...rows.map((row) => columns.map((column) => column.value(row) ?? ''))
  ];
  const stamp = todayIso();

  if (format === 'csv') {
    downloadBlob(createCsvBlob(table), `${filename}-${stamp}.csv`);
    return;
  }

  downloadBlob(createXlsxBlob({ title: filename, sheets: [{ name: 'Dados', rows: table }] }), `${filename}-${stamp}.xlsx`);
}

/**
 * Exporta a listagem inteira (todas as páginas com os filtros atuais) para XLSX/CSV.
 * Retorna a quantidade de linhas exportadas.
 */
export async function exportListing<T, F extends PageQuery>(args: {
  fetchPage: (filters: F) => Promise<PagedLike<T>>;
  filters: F;
  columns: ExportColumn<T>[];
  filename: string;
  format?: ExportFormat;
  maxRows?: number;
}): Promise<number> {
  const rows = await fetchAllRows(args.fetchPage, args.filters, { maxRows: args.maxRows });
  downloadRows(rows, args.columns, args.filename, args.format ?? 'xlsx');
  return rows.length;
}
