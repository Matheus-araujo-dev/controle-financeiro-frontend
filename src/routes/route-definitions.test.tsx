import type { RouteObject } from 'react-router-dom';
import { comprasPlanejadasRouteObjects, financialRouteObjects, supportRegistryRouteObjects } from './route-definitions';

function flatten(routes: RouteObject[], base = ''): Array<{ path: string; route: RouteObject }> {
  return routes.flatMap((route) => {
    const path = route.index ? base : [base, route.path].filter(Boolean).join('/');
    const self = route.element || route.index ? [{ path, route }] : [];
    return [...self, ...flatten(route.children ?? [], path)];
  });
}

describe('route-definitions (R2-FE-32)', () => {
  const grupos = { supportRegistryRouteObjects, comprasPlanejadasRouteObjects, financialRouteObjects };

  it.each(Object.entries(grupos))('%s: toda rota tem elemento e caminhos únicos no grupo', (_nome, routes) => {
    const flat = flatten(routes);
    expect(flat.length).toBeGreaterThan(0);
    for (const { route } of flat) expect(route.element).toBeTruthy();
    const paths = flat.map((item) => item.path);
    expect(paths.filter((path, index) => paths.indexOf(path) !== index)).toEqual([]);
  });

  it('compras planejadas: lista, novo, edição e realizar', () => {
    expect(flatten(comprasPlanejadasRouteObjects).map((item) => item.path)).toEqual(['', 'novo', ':id', ':id/realizar']);
  });

  it('mantém as rotas centrais do uso diário', () => {
    const paths = flatten(financialRouteObjects).map((item) => item.path);
    expect(paths).toEqual(expect.arrayContaining(['contas-pagar', 'contas-receber']));
  });
});
