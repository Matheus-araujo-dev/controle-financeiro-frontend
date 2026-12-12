/**
 * Aviso para totais calculados no cliente com os itens da página atual: quando a lista
 * tem mais itens do que os exibidos, o valor vale só para esta página.
 */
export function pageScopeNote(shown: number, total: number | undefined): string | undefined {
  if (total === undefined || total <= shown) return undefined;
  return `Nesta página: ${shown} de ${total}`;
}
