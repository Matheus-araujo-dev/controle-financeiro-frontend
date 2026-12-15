import { formatCurrencyBRL } from '../../shared/currency';
import type { ParticipanteConta } from '../../types/financeiro';

const formatarPercentual = (valor: number) =>
  `${(Math.round(valor * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

type ParticipantesContaUnicaCardProps = {
  participantes: ParticipanteConta[] | null | undefined;
  /** Quem paga/recebe a conta (primeiro da lista quando não informado). */
  principalId?: string | null;
};

/** Cartão do detalhe: participantes da conta única com a cota (valor e percentual) de cada um. */
export function ParticipantesContaUnicaCard({ participantes, principalId }: ParticipantesContaUnicaCardProps) {
  const lista = participantes ?? [];
  if (lista.length < 2) return null;
  const principal = principalId && lista.some((p) => p.pessoaId === principalId) ? principalId : lista[0].pessoaId;
  return (
    <section aria-label="Participantes da conta única" className="space-y-2.5 rounded-2xl border border-tertiary/20 bg-tertiary/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="material-symbols-outlined text-base text-tertiary" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
            group
          </span>
          <span className="truncate text-[10px] font-bold uppercase tracking-widest text-tertiary">Conta única</span>
        </div>
        <span className="shrink-0 text-[10px] font-bold text-tertiary/70">{lista.length} participantes</span>
      </div>
      <ul className="space-y-1">
        {lista.map((p) => (
          <li key={p.pessoaId} className="flex min-w-0 items-center justify-between gap-2 px-2 py-1 text-xs">
            <span className="min-w-0 truncate font-medium text-on-surface">
              {p.nome ?? 'Pessoa'}
              {p.pessoaId === principal ? <span className="ml-1 text-[10px] font-semibold text-tertiary">(principal)</span> : null}
            </span>
            <span className="shrink-0 text-right font-mono text-on-surface-variant">
              {formatCurrencyBRL(p.valor)} <span className="text-[10px]">· {formatarPercentual(p.percentual)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Linha compacta para listagens: "Conta única: Ana R$ 50,00 · Bia R$ 50,00". */
export function ParticipantesContaUnicaResumo({ participantes }: { participantes: ParticipanteConta[] | null | undefined }) {
  const lista = participantes ?? [];
  if (lista.length < 2) return null;
  const texto = lista.map((p) => `${p.nome ?? 'Pessoa'} ${formatCurrencyBRL(p.valor)}`).join(' · ');
  return (
    <span className="block min-w-0 truncate text-[11px] text-on-surface-variant" title={`Conta única: ${texto}`}>
      <span className="font-semibold text-tertiary">Conta única:</span> {texto}
    </span>
  );
}
