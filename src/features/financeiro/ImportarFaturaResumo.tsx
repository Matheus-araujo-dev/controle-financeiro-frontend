import { descreverResultadoImportacao, type ResultadoImportacaoFatura } from './useImportarFatura';

/** Avisos da prévia (possíveis duplicatas, itens em fatura fechada), comuns à página e ao modal. */
export function ImportacaoAvisosPrevia({ avisos }: { avisos: string[] }) {
  if (avisos.length === 0) return null;
  return (
    <div role="status" className="space-y-1 rounded-xl border border-tertiary/30 bg-tertiary/5 px-4 py-3 text-xs text-on-surface">
      {avisos.map((aviso) => (
        <p key={aviso} className="flex items-start gap-2">
          <span className="material-symbols-outlined text-sm text-tertiary shrink-0">warning</span>
          {aviso}
        </p>
      ))}
    </div>
  );
}

/** Resumo pós-confirmação: criados e o que o servidor deixou de fora, com o motivo. */
export function ImportacaoResultado({ resultado, compacto = false }: { resultado: ResultadoImportacaoFatura; compacto?: boolean }) {
  const linhas = descreverResultadoImportacao(resultado);
  const algoFicouDeFora = resultado.possivelmenteDuplicadas > 0 || resultado.emFaturaFechada > 0;
  return (
    <div
      role="status"
      aria-label="Resultado da importação"
      className={`flex items-start gap-3 border border-primary/20 bg-primary/5 text-sm text-on-surface ${compacto ? 'rounded-xl px-4 py-3' : 'rounded-2xl px-5 py-4'}`}
    >
      <span className="material-symbols-outlined text-xl text-primary shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>
        {algoFicouDeFora ? 'info' : 'check_circle'}
      </span>
      <div>
        <p className="font-bold text-primary">Importação concluída</p>
        <ul className="mt-0.5 space-y-0.5 text-on-surface-variant">
          {linhas.map((linha) => <li key={linha}>{linha}</li>)}
        </ul>
        {resultado.criadas > 0 && !compacto ? (
          <p className="mt-1 text-on-surface-variant">Os lançamentos foram adicionados como contas a pagar.</p>
        ) : null}
      </div>
    </div>
  );
}
