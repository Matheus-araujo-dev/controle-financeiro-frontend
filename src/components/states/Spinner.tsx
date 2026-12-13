/** Carregador em CSS puro (sem antd no caminho inicial, R2-FE-06), com rótulo para leitor de tela. */
export function Spinner({ label = 'Carregando…', className = '' }: { label?: string; className?: string }) {
  return (
    <span role="status" className={`inline-flex items-center justify-center ${className}`}>
      <span aria-hidden="true" className="h-9 w-9 animate-spin rounded-full border-[3px] border-primary/25 border-t-primary motion-reduce:animate-none" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Tela cheia de espera (confirmação de sessão, retorno do login). */
export function FullPageSpinner({ label }: { label?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface">
      <Spinner label={label} />
    </div>
  );
}
