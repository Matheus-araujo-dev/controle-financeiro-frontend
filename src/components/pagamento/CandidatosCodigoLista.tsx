import type { CodigoPagamentoCandidato } from '../../services/http/codigos-pagamento-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { formatarCodigoParaExibir } from '../../shared/codigo-pagamento';

export function descreverCandidato(candidato: CodigoPagamentoCandidato): string {
  const partes = [candidato.tipoDescricao ?? ''];
  if (candidato.valor != null) partes.push(formatCurrencyBRL(candidato.valor));
  if (candidato.vencimento) partes.push(`vence ${formatDateBR(candidato.vencimento)}`);
  if (candidato.nomeRecebedor) partes.push(candidato.nomeRecebedor);
  return partes.filter(Boolean).join(' · ');
}

export function CodigoCandidatoTexto({ candidato }: { candidato: CodigoPagamentoCandidato }) {
  return (
    <span className="min-w-0 space-y-0.5">
      <span className="block text-xs font-semibold text-on-surface">{descreverCandidato(candidato)}</span>
      <span className="block break-all font-mono text-[11px] text-on-surface-variant">{formatarCodigoParaExibir(candidato.codigo ?? '')}</span>
    </span>
  );
}

export function AvisosExtracao({ avisos, erro }: { avisos: string[]; erro?: string | null }) {
  if (!erro && avisos.length === 0) return null;
  return (
    <div className="space-y-1">
      {erro ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs font-semibold text-error">
          {erro}
        </p>
      ) : null}
      {avisos.map((aviso) => (
        <p key={aviso} role="status" className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-on-surface">
          {aviso}
        </p>
      ))}
    </div>
  );
}
