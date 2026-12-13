import { isValidElement, type ComponentType } from 'react';
import { matchRoutes, type RouteObject } from 'react-router-dom';

type Preloadable = ComponentType & { preload?: () => Promise<unknown> };

let registeredRoutes: RouteObject[] = [];
const preloaded = new Set<string>();

/** O roteador registra a árvore de rotas aqui; o shell não precisa importá-lo. */
export function registerRoutesForPreload(routes: RouteObject[]) {
  registeredRoutes = routes;
  preloaded.clear();
}

/**
 * Começa a baixar o chunk da tela antes do clique (R2-FE-15): chamado no `pointerenter`,
 * `focus` e `touchstart` dos itens de menu. Falhas são ignoradas — a navegação tenta de novo.
 */
export function preloadRoute(pathname: string) {
  if (preloaded.has(pathname)) return;
  preloaded.add(pathname);
  for (const match of matchRoutes(registeredRoutes, pathname) ?? []) {
    const element = match.route.element;
    const type = isValidElement(element) ? (element.type as Preloadable) : undefined;
    if (typeof type?.preload === 'function') void type.preload().catch(() => preloaded.delete(pathname));
  }
}
