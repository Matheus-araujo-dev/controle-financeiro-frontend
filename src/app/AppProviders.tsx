import type { PropsWithChildren } from 'react';
import { NotificationCenter } from '../components/feedback/NotificationCenter';

/**
 * Provedores globais. O Ant Design saiu daqui (R2-FE-06): só as rotas que ainda o usam carregam
 * `AntdScope`; os avisos (toasts) são do próprio app.
 */
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <>
      <NotificationCenter />
      {children}
    </>
  );
}
