import { bottomNavItems, isBottomNavItemActive } from './bottom-nav';

const item = (to: string) => bottomNavItems.find((entry) => entry.to === to)!;

describe('bottom nav (PROD-08)', () => {
  it('tem Início, Lançamentos e Faturas (Lançar e Mais são do layout), sem rótulos em maiúsculas', () => {
    expect(bottomNavItems.map((entry) => entry.label)).toEqual(['Início', 'Lançamentos', 'Faturas']);
    expect(bottomNavItems.some((entry) => entry.icon === 'menu')).toBe(false);
  });

  it('Lançamentos fica ativo em Pagar, Receber e Extrato (abas da mesma tela)', () => {
    for (const pathname of ['/contas-pagar', '/contas-receber/abc-123', '/movimentacoes', '/contas-pagar/novo']) {
      expect(isBottomNavItemActive(pathname, item('/contas-pagar'))).toBe(true);
    }
  });

  it('considera sub-rotas e ignora barra final', () => {
    expect(isBottomNavItemActive('/faturas/abc/conciliar', item('/faturas'))).toBe(true);
    expect(isBottomNavItemActive('/dashboard/', item('/dashboard'))).toBe(true);
  });

  it('não casa rotas que apenas começam com o mesmo texto', () => {
    expect(isBottomNavItemActive('/contas-pagarx', item('/contas-pagar'))).toBe(false);
    expect(isBottomNavItemActive('/faturas-antigas', item('/faturas'))).toBe(false);
  });

  it('marca no máximo um item por rota e nenhum fora da barra', () => {
    for (const pathname of ['/dashboard', '/contas-pagar/1', '/contas-receber', '/faturas/9', '/movimentacoes']) {
      expect(bottomNavItems.filter((entry) => isBottomNavItemActive(pathname, entry))).toHaveLength(1);
    }
    expect(bottomNavItems.filter((entry) => isBottomNavItemActive('/familia', entry))).toHaveLength(0);
  });
});
