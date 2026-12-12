export type BottomNavItem = {
  to: string;
  icon: string;
  label: string;
  /** Rotas (e sub-rotas) em que o item fica ativo; o padrão é só `to`. */
  match?: string[];
};

/**
 * Barra inferior de 5 posições (PROD-08): Início · Lançamentos · [Lançar] · Faturas · Mais.
 * A ação "Lançar" fica no centro (entre a 2ª e a 3ª posição) e "Mais" abre o menu
 * completo — ambos renderizados pelo layout. Lançamentos cobre Pagar/Receber/Extrato,
 * que já são abas da mesma tela.
 */
export const bottomNavItems: BottomNavItem[] = [
  { to: '/dashboard', icon: 'grid_view', label: 'Início' },
  { to: '/contas-pagar', icon: 'swap_vert', label: 'Lançamentos', match: ['/contas-pagar', '/contas-receber', '/movimentacoes'] },
  { to: '/faturas', icon: 'credit_card', label: 'Faturas' },
];

function matchesRoute(pathname: string, route: string) {
  const current = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return current === route || current.startsWith(`${route}/`);
}

/**
 * O item fica ativo pela rota atual (igual ou sub-rota), e não pela chave do menu
 * lateral, em que `/contas-pagar` e `/contas-receber` são aliases de `/movimentacoes`.
 */
export function isBottomNavItemActive(pathname: string, item: BottomNavItem): boolean {
  return (item.match ?? [item.to]).some((route) => matchesRoute(pathname, route));
}
