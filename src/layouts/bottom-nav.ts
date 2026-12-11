export type BottomNavItem = {
  to: string;
  icon: string;
  label: string;
};

/**
 * Atalhos da barra inferior (mobile). A ação "Lançar" é renderizada no centro
 * da barra pelo layout, entre a 2ª e a 3ª posição.
 */
export const bottomNavItems: BottomNavItem[] = [
  { to: '/dashboard', icon: 'grid_view', label: 'Home' },
  { to: '/contas-pagar', icon: 'south_west', label: 'Pagar' },
  { to: '/contas-receber', icon: 'north_east', label: 'Receber' },
  { to: '/faturas', icon: 'credit_card', label: 'Faturas' }
];

/**
 * O item fica ativo pela rota atual (igual ou sub-rota), e não pela chave do
 * menu lateral: lá `/contas-pagar` e `/contas-receber` são aliases de
 * `/movimentacoes`, o que deixava esses dois itens sem estado ativo.
 */
export function isBottomNavItemActive(pathname: string, to: string): boolean {
  const current = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return current === to || current.startsWith(`${to}/`);
}
