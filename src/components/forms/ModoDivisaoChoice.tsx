import type { ModoDivisaoConta } from '../../types/financeiro';
import type { ModoDivisaoEscolha } from '../../shared/modo-divisao';

type Pessoa = { id: string; label: string };

type ModoDivisaoChoiceProps = {
  modo: ModoDivisaoEscolha;
  onModoChange: (modo: ModoDivisaoConta) => void;
  /** Pessoas selecionadas, principal primeiro. */
  pessoas: Pessoa[];
  onPrincipalChange: (id: string) => void;
  /** "paga" (contas a pagar) ou "recebe" (contas a receber, do ponto de vista de quem paga). */
  verboPrincipal?: string;
  disabled?: boolean;
  error?: string | null;
  /** Prefixo dos ids/nome do grupo (várias instâncias na mesma tela, ex.: linhas da revisão). */
  idPrefix?: string;
  compact?: boolean;
  /** Modo já gravado (edição de conta única): mostra o modo sem permitir trocar. */
  fixo?: boolean;
};

const OPCOES: Array<{ value: ModoDivisaoConta; titulo: string; detalhe: string }> = [
  { value: 'ContaPorPessoa', titulo: '1 conta para cada pessoa', detalhe: 'Cada um fica com a sua conta.' },
  { value: 'ContaUnica', titulo: '1 conta com todos', detalhe: 'Conta única, com a cota de cada um.' }
];

/**
 * Escolha obrigatória quando há 2+ responsáveis: uma conta por pessoa ou conta única.
 * Sem padrão: enquanto nada for marcado, o envio fica bloqueado pela validação de quem usa.
 */
export function ModoDivisaoChoice({
  modo,
  onModoChange,
  pessoas,
  onPrincipalChange,
  verboPrincipal = 'paga',
  disabled = false,
  error,
  idPrefix = 'modo-divisao',
  compact = false,
  fixo = false
}: ModoDivisaoChoiceProps) {
  const principalId = pessoas[0]?.id ?? '';
  return (
    <div className="space-y-1.5" data-testid={`${idPrefix}-choice`}>
      {fixo ? (
        <p className="px-1 text-[11px] text-on-surface-variant">
          <span className="font-semibold text-primary">1 conta com todos (conta única)</span> — ajuste as cotas abaixo.
        </p>
      ) : (
      <div
        role="radiogroup"
        aria-label="Como dividir entre as pessoas"
        aria-invalid={error ? true : undefined}
        className={`grid gap-1.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}
      >
        {OPCOES.map((opcao) => {
          const ativo = modo === opcao.value;
          return (
            <button
              key={opcao.value}
              type="button"
              role="radio"
              aria-checked={ativo}
              disabled={disabled}
              onClick={() => onModoChange(opcao.value)}
              className={`tap-44 min-w-0 rounded-xl px-3 py-2 text-left ring-1 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                ativo
                  ? 'bg-primary/15 ring-primary/50 text-primary'
                  : error
                    ? 'bg-surface-container ring-error/50 text-on-surface hover:bg-on-surface/5'
                    : 'bg-surface-container ring-on-surface/10 text-on-surface hover:bg-on-surface/5'
              }`}
            >
              <span className="block text-xs font-semibold">{opcao.titulo}</span>
              {!compact && <span className="block text-[11px] text-on-surface-variant">{opcao.detalhe}</span>}
            </button>
          );
        })}
      </div>
      )}
      {error ? <span className="block text-xs text-error" role="alert">{error}</span> : null}

      {modo === 'ContaUnica' && pessoas.length > 1 && (
        <label className="flex min-w-0 items-center justify-between gap-2 px-1 text-[11px] text-on-surface-variant">
          <span className="shrink-0">Quem {verboPrincipal}</span>
          <select
            aria-label={`Quem ${verboPrincipal} a conta única`}
            value={principalId}
            disabled={disabled}
            onChange={(event) => onPrincipalChange(event.target.value)}
            className="min-w-0 max-w-[60%] truncate rounded-lg bg-surface-container px-2 py-1 text-xs font-medium text-on-surface outline-none ring-1 ring-on-surface/10 focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
          >
            {pessoas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
