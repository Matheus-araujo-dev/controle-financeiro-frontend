import { useRouteError, isRouteErrorResponse } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { ErrorPanel } from '../components/ErrorBoundary';

/**
 * UI amigável para erros de rota/loader/import dinâmico do React Router.
 * O React Router intercepta esses erros ANTES do ErrorBoundary React de topo, então
 * sem um `errorElement` o usuário veria a tela crua padrão do router.
 */
export function RouteErrorPage() {
  const error = useRouteError();

  let message = 'Ocorreu um erro inesperado ao carregar esta página.';
  let detail: string | undefined;
  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? 'Página não encontrada.' : 'Não foi possível carregar esta página.';
    detail = `Erro ${error.status}: ${error.statusText}`;
  } else if (error instanceof Error) {
    detail = error.message;
  }

  const isChunkError = error instanceof Error && /dynamically imported module|Importing a module script failed/i.test(error.message);

  return (
    <ErrorPanel
      fullScreen
      message={isChunkError ? 'Uma nova versão do app foi publicada. Recarregue para continuar.' : message}
      detail={detail}
      actions={
        <>
          <Button
            type="button"
            onClick={() => window.location.reload()}
            icon={<span aria-hidden="true" className="material-symbols-outlined text-sm">refresh</span>}
          >
            Recarregar página
          </Button>
          <Button type="button" variant="secondary" onClick={() => (window.location.href = '/dashboard')}>
            Ir para o início
          </Button>
        </>
      }
    />
  );
}
