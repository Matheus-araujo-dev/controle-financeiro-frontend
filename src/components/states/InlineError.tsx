interface InlineErrorProps {
  message: string;
  onRetry?: () => void;
  className?: string;
}

/**
 * Falha de carregamento dentro de um card (UX-W-05): nunca mostrar "vazio" ou R$ 0,00 quando a
 * consulta falhou. Mensagem curta + "Tentar novamente". A largura mínima do texto faz o botão
 * descer de linha em card estreito, em vez de espremer a mensagem até encavalar nele.
 */
export function InlineError({ message, onRetry, className = '' }: InlineErrorProps) {
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-3 rounded-2xl border border-error/20 bg-error/10 px-4 py-3 text-sm text-error ${className}`}>
      <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-lg">error</span>
      <p className="m-0 min-w-40 flex-1 font-semibold">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 rounded-xl px-3 text-xs font-bold uppercase tracking-wider text-error hover:bg-error/10 focus-visible:outline-2 focus-visible:outline-error"
        >
          Tentar novamente
        </button>
      ) : null}
    </div>
  );
}
