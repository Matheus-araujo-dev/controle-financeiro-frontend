/**
 * Retorno visual enquanto o chunk da tela chega (R2-FE-15): barra de progresso fixa sob o
 * header e esqueleto da área de conteúdo, sem desmontar o shell.
 */
export function RouteLoading() {
  return (
    <div role="status" aria-live="polite" data-testid="route-loading">
      <span className="sr-only">Carregando tela…</span>
      <div aria-hidden="true" className="fixed inset-x-0 top-(--shell-header-h) z-[60] h-0.5 overflow-hidden bg-primary/15">
        <div className="route-progress h-full w-1/3 bg-primary motion-reduce:w-full motion-reduce:animate-none" />
      </div>
      <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
        <div className="h-24 rounded-card bg-surface-container-low" />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="h-28 rounded-card bg-surface-container-low" />
          <div className="h-28 rounded-card bg-surface-container-low max-md:hidden" />
          <div className="h-28 rounded-card bg-surface-container-low max-md:hidden" />
        </div>
        <div className="h-64 rounded-card bg-surface-container-low" />
      </div>
    </div>
  );
}
