import { useMemo, type PropsWithChildren } from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import ptBR from 'antd/locale/pt_BR';
import { NotificationCenter } from '../components/feedback/NotificationCenter';
import { useThemeStore } from '../store/theme-store';
import { buildAntdTheme } from './theme-tokens';

export function AppProviders({ children }: PropsWithChildren) {
  // Tema claro/escuro/sistema (PROD-07): o antd acompanha o mesmo tema do Tailwind.
  const resolvedTheme = useThemeStore((state) => state.resolved);
  const antdTheme = useMemo(() => buildAntdTheme(resolvedTheme), [resolvedTheme]);

  return (
    // UX-W-04: estilos do antd em `@layer antd` (abaixo de components/utilities, ver theme.css),
    // para as classes do Tailwind valerem também em links e componentes do antd sem `!`.
    <StyleProvider layer>
      <ConfigProvider locale={ptBR} theme={antdTheme}>
        <AntdApp>
          <NotificationCenter />
          {children}
        </AntdApp>
      </ConfigProvider>
    </StyleProvider>
  );
}
