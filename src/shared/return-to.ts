/** Estado de navegação para voltar à tela de origem (com filtros, ordenação e página na URL). */
export type ReturnToState = { returnTo?: string };

/** Lê `returnTo` do `location.state`; só aceita caminhos internos (começam com "/", não "//"). */
export function readReturnTo(state: unknown): string | undefined {
  if (!state || typeof state !== 'object') return undefined;
  const valor = (state as ReturnToState).returnTo;
  if (typeof valor !== 'string' || !valor.startsWith('/') || valor.startsWith('//')) return undefined;
  return valor;
}

/** Monta o estado com o caminho atual (path + query) para a tela de destino poder voltar. */
export function returnToState(location: { pathname: string; search: string }): ReturnToState {
  return { returnTo: `${location.pathname}${location.search}` };
}
