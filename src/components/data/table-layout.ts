export type ColumnLayout = 'text' | 'date' | 'money' | 'number' | 'compact' | 'status' | 'actions';
type Column = { key?: string; dataIndex?: string | number | readonly (string | number)[]; title?: unknown; width?: number | string; layout?: ColumnLayout; mobileRole?: string };
// Mínimos calibrados para Contas a pagar/receber (9 colunas + seleção) caberem sem rolagem
// horizontal num desktop de 1280 px com o menu lateral aberto. A coluna de ações comporta três
// botões de 28 px; com mais que isso a coluna precisa de `width` próprio.
const minimums: Record<ColumnLayout, number> = { text: 96, compact: 104, date: 124, money: 120, number: 88, status: 108, actions: 120 };
const widths: Partial<Record<ColumnLayout, string>> = { compact: 'clamp(104px, 10cqi, 200px)', date: 'clamp(124px, 8cqi, 156px)', money: 'clamp(120px, 10cqi, 184px)', number: 'clamp(88px, 6cqi, 104px)', status: 'clamp(108px, 8cqi, 128px)', actions: '120px' };
export function resolveColumnLayout(column: Column) {
  const key = String(column.key ?? column.dataIndex ?? '').toLowerCase();
  const role: ColumnLayout = column.layout ?? (
    ['acoes', 'actions'].includes(key) ? 'actions' :
    column.mobileRole === 'value' || /^(valor|saldo|limite|receitas$|despesas$|entradas|saidas|total(receita|despesa|pagar|receber))/.test(key) ? 'money' :
    column.mobileRole === 'date' || /^(data|vencimento|fechamento|competencia|inicio$|fim$|mes$)/.test(key) ? 'date' :
    column.mobileRole === 'status' || /^(status|ativo|situacao)/.test(key) ? 'status' :
    /^(formapagamento|tipo|bandeira)/.test(key) ? 'compact' :
    /^(quantidade|numero(parcela|itens)|parcela|percentual|dias|itens$|dia$)/.test(key) ? 'number' : 'text');
  return { role, width: typeof column.width === 'number' ? `${column.width}px` : column.width ?? widths[role], minimum: typeof column.width === 'number' ? column.width : minimums[role] };
}
export function tableMinimumWidth(columns: Column[]) {
  return columns.reduce((total, column) => total + resolveColumnLayout(column).minimum, 0);
}
