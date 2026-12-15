import { useEffect, useRef } from 'react';
import type { ModoDivisaoConta } from '../../types/financeiro';
import type { ModoDivisaoEscolha } from '../../shared/modo-divisao';
import { ComboBox } from './ComboBox';
import { formLabelClass } from './FormPrimitives';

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
  /**
   * Muda a cada tentativa de envio barrada (ex.: o objeto de erro do react-hook-form): com `error`,
   * a escolha é rolada para a tela e recebe o foco.
   */
  focusSignal?: unknown;
};

const OPCOES: Array<{ value: ModoDivisaoConta; titulo: string; detalhe: string; icone: string }> = [
  { value: 'ContaPorPessoa', titulo: '1 conta para cada pessoa', detalhe: 'Cada um fica com a sua conta.', icone: 'person' },
  { value: 'ContaUnica', titulo: '1 conta com todos', detalhe: 'Conta única, com a cota de cada um.', icone: 'groups' }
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
  fixo = false,
  focusSignal
}: ModoDivisaoChoiceProps) {
  const principalId = pessoas[0]?.id ?? '';
  const pendente = !fixo && !modo;
  const tituloId = `${idPrefix}-titulo`;
  const principalLabelId = `${idPrefix}-principal-label`;
  const sectionRef = useRef<HTMLDivElement>(null);
  const radiosRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusSignal === undefined || !error) return;
    sectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    radiosRef.current?.querySelector<HTMLButtonElement>('[role="radio"]')?.focus({ preventScroll: true });
  }, [focusSignal, error]);

  return (
    <div
      ref={sectionRef}
      data-testid={`${idPrefix}-choice`}
      className={`space-y-2 rounded-2xl ${compact ? 'p-2' : 'p-3'} ring-1 transition-colors ${
        error ? 'bg-error/5 ring-error/50' : pendente ? 'bg-warning/10 ring-warning/50' : 'bg-surface-container-low ring-on-surface/10'
      }`}
    >
      <div className="space-y-0.5 px-1">
        <p id={tituloId} className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-on-surface`}>
          Como lançar para {pessoas.length} pessoas?
        </p>
        {pendente && !error ? (
          <p className="flex items-center gap-1 text-[11px] font-medium text-warning">
            <span aria-hidden="true" className="material-symbols-outlined text-sm leading-none">info</span>
            Escolha uma opção para continuar.
          </p>
        ) : null}
      </div>

      {fixo ? (
        <p className="px-1 text-[11px] text-on-surface-variant">
          <span className="font-semibold text-primary">1 conta com todos (conta única)</span> — ajuste as cotas abaixo.
        </p>
      ) : (
        <div
          ref={radiosRef}
          role="radiogroup"
          aria-label="Como dividir entre as pessoas"
          aria-describedby={tituloId}
          aria-invalid={error ? true : undefined}
          className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}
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
                className={`tap-44 flex min-w-0 items-start gap-2.5 rounded-xl ${compact ? 'px-3 py-2' : 'px-3.5 py-3'} text-left ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 ${
                  ativo
                    ? 'bg-primary/15 ring-2 ring-primary/60 text-primary'
                    : error
                      ? 'bg-surface-container ring-error/50 text-on-surface hover:bg-on-surface/5'
                      : 'bg-surface-container ring-on-surface/15 text-on-surface hover:bg-on-surface/5'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ring-2 ${ativo ? 'ring-primary' : 'ring-on-surface-variant/50'}`}
                >
                  {ativo ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{opcao.titulo}</span>
                  {!compact && <span className="block text-xs text-on-surface-variant">{opcao.detalhe}</span>}
                </span>
                {!compact && (
                  <span aria-hidden="true" className={`material-symbols-outlined ml-auto text-xl ${ativo ? 'text-primary' : 'text-on-surface-variant/60'}`}>
                    {opcao.icone}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {error ? <span className="block px-1 text-xs font-bold text-error" role="alert">{error}</span> : null}

      {modo === 'ContaUnica' && pessoas.length > 1 && (
        <div className="space-y-1">
          <span id={principalLabelId} className={formLabelClass}>Quem {verboPrincipal}</span>
          <ComboBox
            compact
            aria-label={`Quem ${verboPrincipal} a conta única`}
            value={principalId}
            disabled={disabled}
            onChange={(id) => {
              if (id && id !== principalId) onPrincipalChange(id);
            }}
            options={pessoas.map((p) => ({ value: p.id, label: p.label }))}
          />
        </div>
      )}
    </div>
  );
}
