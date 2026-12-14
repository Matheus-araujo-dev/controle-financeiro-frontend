import type { ComponentType } from 'react';
import { lazyWithRetry } from './lazy-with-retry';

/**
 * `lazy` para rotas que ainda usam componentes do Ant Design: carrega a página e, em paralelo,
 * os provedores do antd (`AntdScope`), e envolve a página neles. As demais rotas — e a tela de
 * login — não carregam o antd (R2-FE-06).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithAntd<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazyWithRetry(async () => {
    const [page, scope] = await Promise.all([factory(), import('../app/AntdScope')]);
    const Page = page.default as ComponentType<Record<string, unknown>>;
    const Scope = scope.default;
    function PageWithAntd(props: Record<string, unknown>) {
      return (
        <Scope>
          <Page {...props} />
        </Scope>
      );
    }
    return { default: PageWithAntd as unknown as T };
  });
}
