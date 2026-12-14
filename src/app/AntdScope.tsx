import { useMemo, type PropsWithChildren } from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import ptBR from 'antd/locale/pt_BR';
import { useThemeStore } from '../store/theme-store';
import { buildAntdTheme } from './theme-tokens';

/**
 * Provedores do Ant Design (tema, locale pt-BR e `App`), usados só pelas rotas que ainda têm
 * componentes do antd (ver `withAntd` em `routes/lazy-with-antd.tsx`). Fora delas o antd não é
 * carregado: antes ele envolvia o app inteiro e somava ~100 kB gzip ao carregamento inicial
 * (R2-FE-06).
 */
export default function AntdScope({ children }: PropsWithChildren) {
  // Tema claro/escuro/sistema (PROD-07): o antd acompanha o mesmo tema do Tailwind.
  const resolvedTheme = useThemeStore((state) => state.resolved);
  const antdTheme = useMemo(() => buildAntdTheme(resolvedTheme), [resolvedTheme]);

  return (
    // UX-W-04: estilos do antd em `@layer antd` (abaixo de components/utilities, ver theme.css),
    // para as classes do Tailwind valerem também em links e componentes do antd sem `!`.
    <StyleProvider layer>
      <ConfigProvider locale={ptBR} theme={antdTheme}>
        <AntdApp>{children}</AntdApp>
      </ConfigProvider>
    </StyleProvider>
  );
}
