import { bottomNavItems, isBottomNavItemActive } from './bottom-nav';

describe('bottom nav', () => {
  it('marca Pagar e Receber como ativos nas rotas que são aliases de /movimentacoes', () => {
    expect(isBottomNavItemActive('/contas-pagar', '/contas-pagar')).toBe(true);
    expect(isBottomNavItemActive('/contas-receber', '/contas-receber')).toBe(true);
  });

  it('considera sub-rotas (novo, detalhe, importar) como parte do item', () => {
    expect(isBottomNavItemActive('/contas-pagar/novo', '/contas-pagar')).toBe(true);
    expect(isBottomNavItemActive('/contas-receber/abc-123', '/contas-receber')).toBe(true);
    expect(isBottomNavItemActive('/faturas/importar', '/faturas')).toBe(true);
  });

  it('ignora barra final', () => {
    expect(isBottomNavItemActive('/dashboard/', '/dashboard')).toBe(true);
  });

  it('não casa rotas que apenas começam com o mesmo texto', () => {
    expect(isBottomNavItemActive('/contas-pagarx', '/contas-pagar')).toBe(false);
    expect(isBottomNavItemActive('/faturas-antigas', '/faturas')).toBe(false);
  });

  it('não marca nada em rotas fora da barra', () => {
    for (const item of bottomNavItems) {
      expect(isBottomNavItemActive('/movimentacoes', item.to)).toBe(false);
      expect(isBottomNavItemActive('/familia', item.to)).toBe(false);
    }
  });

  it('marca no máximo um item por rota', () => {
    for (const pathname of ['/dashboard', '/contas-pagar/1', '/contas-receber', '/faturas/9']) {
      expect(bottomNavItems.filter((item) => isBottomNavItemActive(pathname, item.to))).toHaveLength(1);
    }
  });

  it('não usa o ícone de menu nem rótulo de cadastro para atalhos de página', () => {
    expect(bottomNavItems.some((item) => item.icon === 'menu')).toBe(false);
    expect(bottomNavItems.find((item) => item.to === '/faturas')?.label).toBe('Faturas');
  });
});
