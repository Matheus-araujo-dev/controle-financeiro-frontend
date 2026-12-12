import { Component, type ReactNode } from 'react';
import { Button } from './ui/Button';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  /** Quando muda (ex.: a rota), o erro é descartado e os filhos são montados de novo. */
  resetKey?: string;
  /** `page` ocupa a tela toda (raiz); `inline` fica dentro do shell (rotas). */
  variant?: 'page' | 'inline';
}

interface State {
  hasError: boolean;
  message?: string;
}

/** Bloco de erro com mensagem amigável; o detalhe técnico só aparece em desenvolvimento (UX-W-30). */
export function ErrorPanel({
  message,
  detail,
  fullScreen,
  actions,
}: {
  message: string;
  detail?: string;
  fullScreen: boolean;
  actions: ReactNode;
}) {
  return (
    <div className={`flex items-center justify-center ${fullScreen ? 'min-h-dvh bg-surface p-8' : 'py-10'}`}>
      <div role="alert" className="flex w-full max-w-2xl flex-col items-center rounded-3xl border border-outline-variant/10 bg-surface-container-low p-8 text-center shadow-2xl">
        <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-error/10 text-error">
          <span aria-hidden="true" className="material-symbols-outlined text-5xl">
            error
          </span>
        </div>
        <h1 className="font-headline text-2xl font-bold text-on-surface">Algo deu errado</h1>
        <p className="mt-2 max-w-xl text-sm font-medium text-on-surface-variant">{message}</p>
        {import.meta.env.DEV && detail && (
          <details className="mt-4 w-full text-left text-xs text-on-surface-variant">
            <summary className="cursor-pointer">Detalhes técnicos (só em desenvolvimento)</summary>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg bg-surface-container p-3">{detail}</pre>
          </details>
        )}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">{actions}</div>
      </div>
    </div>
  );
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(previous: Props) {
    if (this.state.hasError && previous.resetKey !== this.props.resetKey) this.reset();
  }

  reset = () => this.setState({ hasError: false, message: undefined });

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <ErrorPanel
          message="Ocorreu um erro inesperado nesta página. Tente novamente; se continuar, recarregue o app."
          detail={this.state.message}
          fullScreen={this.props.variant !== 'inline'}
          actions={
            <>
              <Button
                type="button"
                onClick={() => window.location.reload()}
                icon={<span aria-hidden="true" className="material-symbols-outlined text-sm">refresh</span>}
              >
                Recarregar página
              </Button>
              <Button type="button" variant="secondary" onClick={this.reset}>
                Tentar novamente
              </Button>
            </>
          }
        />
      );
    }

    return this.props.children;
  }
}

/** Boundary em volta do conteúdo da rota: um erro na página não derruba o shell. */
export function RouteErrorBoundary({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  return (
    <ErrorBoundary variant="inline" resetKey={resetKey}>
      {children}
    </ErrorBoundary>
  );
}
