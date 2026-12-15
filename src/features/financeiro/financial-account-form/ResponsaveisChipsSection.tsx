import { useEffect, useRef, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { ComboBox } from '../../../components/forms/ComboBox';
import { QuickAddPessoaModal } from '../../cadastros/quick-add/QuickAddPessoaModal';
import { CurrencyInput } from '../../../shared/CurrencyInput';
import { formatCurrencyBRL, redistributeCurrency, splitCurrencyEvenly, sumCurrency, toCentavos } from '../../../shared/currency';
import { fieldLabelClass, errorTextClass } from './field-classes';
import { ModoDivisaoChoice } from '../../../components/forms/ModoDivisaoChoice';
import { definirPrincipal, precisaEscolherModoDivisao } from '../../../shared/modo-divisao';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';
import type { SelectOption } from '../module-config';

type ResponsaveisChipsSectionProps = {
  form: FinancialAccountFormApi;
  personRole?: 'recebedor' | 'pagador';
};

export function ResponsaveisChipsSection({ form, personRole = 'recebedor' }: ResponsaveisChipsSectionProps) {
  const { control, errors, canEdit, membroOptions, setValue, reloadResponsavelOptions } = form;
  const isPagador = personRole === 'pagador';
  // Os chips são sempre quem paga (pagadorId + pagadoresAdicionaisIds): membros em contas a pagar,
  // pagadores em contas a receber. As duas listas vêm de `loadResponsavelOptions` (ehPagador).
  const chipOptions = membroOptions;

  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const membroId = useWatch({ control, name: 'responsavelId' }) ?? '';
  const pagadoresAdicionaisIds = useWatch({ control, name: 'responsaveisAdicionaisIds' }) ?? [];
  const pagadoresValores = useWatch({ control, name: 'responsaveisValores' }) ?? [];
  const modoDivisao = useWatch({ control, name: 'modoDivisao' }) ?? '';
  // Conta única já gravada: o modo fica fixo e só as cotas/principal são editáveis.
  const contaUnicaGravada = (form.participantes?.length ?? 0) >= 2;

  const allSelected: Array<{ id: string; label: string }> = buildChipList(
    membroId,
    pagadoresAdicionaisIds,
    chipOptions
  );

  const count = allSelected.length;
  const valorLiquido = form.valorLiquido;

  const available = chipOptions.filter(
    (o) => o.value !== membroId && !pagadoresAdicionaisIds.includes(o.value)
  );

  // Valores digitados valem para o líquido em que foram distribuídos; se o líquido muda,
  // volta-se à divisão igual (senão a soma deixa de fechar e o envio fica errado).
  const liquidoAnterior = useRef(valorLiquido);
  const somaValoresCentavos = toCentavos(sumCurrency(pagadoresValores));
  const quantidadeValores = pagadoresValores.length;
  useEffect(() => {
    if (toCentavos(liquidoAnterior.current) === toCentavos(valorLiquido)) return;
    liquidoAnterior.current = valorLiquido;
    // Cotas carregadas junto com o valor (edição de conta única) já fecham o líquido: mantém.
    if (quantidadeValores > 0 && somaValoresCentavos !== toCentavos(valorLiquido)) {
      setValue('responsaveisValores', [], { shouldValidate: false });
    }
  }, [valorLiquido, quantidadeValores, somaValoresCentavos, setValue]);

  const valoresExibidos = pagadoresValores.length === count ? pagadoresValores : splitCurrencyEvenly(valorLiquido, count);

  function getValorForIndex(i: number): number {
    return valoresExibidos[i] ?? 0;
  }

  // Pessoas cujo valor o usuário já digitou (R2-FE-45): ficam travadas e o restante é dividido só
  // entre as demais. A trava vale enquanto a divisão personalizada existir.
  const [travados, setTravados] = useState<ReadonlySet<string>>(new Set());
  const travadosAtivos = pagadoresValores.length === count ? travados : EMPTY_LOCKS;

  function handleValorChange(changedIndex: number, newValor: number) {
    const locked = new Set(allSelected.flatMap((chip, i) => (travadosAtivos.has(chip.id) ? [i] : [])));
    const novosValores = redistributeCurrency(valorLiquido, count, changedIndex, newValor, { current: valoresExibidos, locked });
    setTravados(new Set([...travadosAtivos, allSelected[changedIndex].id]));
    setValue('responsaveisValores', novosValores, { shouldValidate: false });
  }

  // S21: a divisão pode ser informada em percentual; o que vale (e é enviado) continua sendo o valor.
  const [modoEscolhido, setModo] = useState<'valor' | 'percentual'>('valor');
  const modo = valorLiquido > 0 ? modoEscolhido : 'valor';
  const percentualDe = (valor: number) => (valorLiquido > 0 ? Math.round((valor / valorLiquido) * 1000) / 10 : 0);

  function handlePercentualChange(index: number, percentual: number) {
    const limitado = Math.min(100, Math.max(0, percentual));
    handleValorChange(index, Math.round(toCentavos(valorLiquido) * (limitado / 100)) / 100);
  }

  function handleDividirIgualmente() {
    setTravados(new Set());
    setValue('responsaveisValores', [], { shouldValidate: false });
  }

  function handleRemove(id: string) {
    if (id === membroId) {
      const [next, ...rest] = pagadoresAdicionaisIds;
      setValue('responsavelId', next ?? '', { shouldValidate: true });
      setValue('responsaveisAdicionaisIds', rest ?? [], { shouldValidate: true });
    } else {
      setValue('responsaveisAdicionaisIds', pagadoresAdicionaisIds.filter((x: string) => x !== id), { shouldValidate: true });
    }
    setValue('responsaveisValores', [], { shouldValidate: false });
  }

  function handleQuickAddSuccess(newId: string) {
    void reloadResponsavelOptions().then(() => {
      if (!membroId) {
        setValue('responsavelId', newId, { shouldValidate: true });
      } else {
        setValue('responsaveisAdicionaisIds', [...pagadoresAdicionaisIds, newId], { shouldValidate: true });
      }
      setValue('responsaveisValores', [], { shouldValidate: false });
    });
  }

  function handlePrincipalChange(principalId: string) {
    const ids = allSelected.map((chip) => chip.id);
    const resultado = definirPrincipal(ids, pagadoresValores.length === count ? pagadoresValores : [], principalId);
    const [principal, ...demais] = resultado.ids;
    setValue('responsavelId', principal ?? '', { shouldValidate: true });
    setValue('responsaveisAdicionaisIds', demais, { shouldValidate: true });
    if (resultado.valores.length === count) setValue('responsaveisValores', resultado.valores, { shouldValidate: false });
  }

  const totalValores = count > 0 ? sumCurrency(valoresExibidos) : 0;
  const diferencaCentavos = toCentavos(valorLiquido) - toCentavos(totalValores);
  const totalFecha = count > 1 && diferencaCentavos === 0;

  return (
    <div className="space-y-2">
      <label className={fieldLabelClass}>{isPagador ? `Pagador${count > 1 ? 'es' : ''}` : `Membro${count > 1 ? 's' : ''}`}</label>

      {/* Hidden controllers to wire into RHF */}
      <Controller control={control} name="responsavelId" render={() => <input type="hidden" />} />
      <Controller control={control} name="responsaveisAdicionaisIds" render={() => <input type="hidden" />} />
      <Controller control={control} name="responsaveisValores" render={() => <input type="hidden" />} />

      {canEdit && (
        <ComboBox
          value=""
          onChange={(id) => {
            if (!id) return;
            if (!membroId) {
              setValue('responsavelId', id, { shouldValidate: true });
            } else {
              setValue('responsaveisAdicionaisIds', [...pagadoresAdicionaisIds, id], { shouldValidate: true });
            }
            setValue('responsaveisValores', [], { shouldValidate: false });
          }}
          aria-label={isPagador ? 'Adicionar pagador' : 'Adicionar membro'}
          onAddNew={() => setQuickAddOpen(true)}
          addNewLabel="Nova pessoa"
        >
          <option value="">{isPagador ? 'Adicionar pagador...' : 'Adicionar membro...'}</option>
          {available.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </ComboBox>
      )}

      {errors.responsavelId ? (
        <span className={errorTextClass}>{errors.responsavelId.message}</span>
      ) : null}

      <Controller control={control} name="modoDivisao" render={() => <input type="hidden" />} />
      {/* Chips + valores por membro */}
      {allSelected.length > 0 && (
        <div className="space-y-1.5">
          {count > 1 && valorLiquido > 0 && (
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] text-on-surface-variant">Dividir por</span>
              <div role="group" aria-label="Como informar a divisão" className="inline-flex overflow-hidden rounded-lg ring-1 ring-on-surface/10">
                {(['valor', 'percentual'] as const).map((opcao) => (
                  <button
                    key={opcao}
                    type="button"
                    aria-pressed={modo === opcao}
                    onClick={() => setModo(opcao)}
                    className={`tap-44 min-w-11 px-3 py-1 text-[11px] font-semibold transition-colors ${
                      modo === opcao ? 'bg-primary/20 text-primary' : 'text-on-surface-variant hover:bg-on-surface/5'
                    }`}
                  >
                    {opcao === 'valor' ? 'Valor (R$)' : 'Percentual (%)'}
                  </button>
                ))}
              </div>
            </div>
          )}
          {allSelected.map((chip, i) => (
            <div
              key={chip.id}
              className="flex items-center gap-2 rounded-xl border border-on-surface/8 bg-surface-container px-3 py-2"
            >
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-on-surface">
                {chip.label}
                {count > 1 && modoDivisao === 'ContaUnica' && i === 0 ? (
                  <span className="ml-1 text-[10px] font-semibold text-primary">(principal)</span>
                ) : null}
              </span>

              {count > 1 && modo === 'percentual' && (
                <PercentualInput
                  label={`Percentual de ${chip.label}`}
                  value={percentualDe(getValorForIndex(i))}
                  disabled={!canEdit}
                  onCommit={(v) => handlePercentualChange(i, v)}
                />
              )}
              {count > 1 && modo === 'percentual' && (
                <span className="w-20 shrink-0 text-right text-[11px] text-on-surface-variant">{formatCurrencyBRL(getValorForIndex(i))}</span>
              )}

              {count > 1 && modo === 'valor' && (
                <CurrencyInput
                  aria-label={`Valor de ${chip.label}`}
                  value={getValorForIndex(i)}
                  onChange={(v) => handleValorChange(i, v ?? 0)}
                  disabled={!canEdit}
                  className="w-24 min-w-0 shrink rounded-xl bg-surface-container ring-1 ring-on-surface/5 px-2 py-1 text-right text-xs font-medium text-on-surface outline-none transition-all focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
                />
              )}

              {canEdit && (
                <button
                  type="button"
                  aria-label={`Remover ${chip.label}`}
                  onClick={() => handleRemove(chip.id)}
                  className="tap-44 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary/70 transition-colors hover:bg-primary/40 hover:text-primary leading-none"
                >
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true">
                    <path d="M1 1l6 6M7 1L1 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                </button>
              )}
            </div>
          ))}

          {precisaEscolherModoDivisao(count) && !contaUnicaGravada && (
            <ModoDivisaoChoice
              modo={modoDivisao}
              onModoChange={(modo) => setValue('modoDivisao', modo, { shouldValidate: true, shouldDirty: true })}
              pessoas={allSelected}
              onPrincipalChange={handlePrincipalChange}
              disabled={!canEdit}
              error={errors.modoDivisao?.message ?? null}
              focusSignal={errors.modoDivisao}
            />
          )}
          {precisaEscolherModoDivisao(count) && contaUnicaGravada && (
            <ModoDivisaoChoice
              modo="ContaUnica"
              onModoChange={() => undefined}
              pessoas={allSelected}
              onPrincipalChange={handlePrincipalChange}
              disabled={!canEdit}
              fixo
            />
          )}

          {count > 1 && canEdit && pagadoresValores.length === count && (
            <button
              type="button"
              onClick={handleDividirIgualmente}
              className="tap-44 px-1 text-[11px] font-semibold text-primary hover:underline"
            >
              Dividir igualmente
            </button>
          )}

          {count > 1 && (
            <div className="flex items-center justify-between px-1 text-[11px]">
              <span className="text-on-surface-variant/60">Total distribuído</span>
              <span className={totalFecha ? 'font-medium text-primary' : 'font-medium text-error'}>
                {formatCurrencyBRL(totalValores)}
                {totalFecha
                  ? ' ✓'
                  : diferencaCentavos > 0
                    ? ` (faltam ${formatCurrencyBRL(diferencaCentavos / 100)})`
                    : ` (excede ${formatCurrencyBRL(-diferencaCentavos / 100)})`}
              </span>
            </div>
          )}
          {errors.responsaveisValores ? (
            <span className={errorTextClass}>{errors.responsaveisValores.message}</span>
          ) : null}
        </div>
      )}


      <QuickAddPessoaModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSuccess={handleQuickAddSuccess}
        defaultRole={isPagador ? 'pagador' : 'membro'}
      />
    </div>
  );
}

const EMPTY_LOCKS: ReadonlySet<string> = new Set();

const formatarPercentual = (valor: number) => String(valor).replace('.', ',');

/** Campo de percentual com rascunho próprio: só aplica ao sair do campo ou no Enter. */
function PercentualInput({ label, value, disabled, onCommit }: { label: string; value: number; disabled: boolean; onCommit: (value: number) => void }) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  function aplicar() {
    if (rascunho === null) return;
    const numero = Number(rascunho.replace(',', '.'));
    setRascunho(null);
    if (rascunho.trim() !== '' && Number.isFinite(numero) && numero !== value) onCommit(numero);
  }
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-on-surface-variant">
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        disabled={disabled}
        value={rascunho ?? formatarPercentual(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setRascunho(event.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
        onBlur={aplicar}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          aplicar();
        }}
        className="w-14 min-w-0 rounded-xl bg-surface-container px-2 py-1 text-right text-xs font-medium text-on-surface outline-none ring-1 ring-on-surface/5 transition-all focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
      />
      %
    </span>
  );
}

function buildChipList(
  primary: string,
  additional: string[],
  options: SelectOption[]
): Array<{ id: string; label: string }> {
  const byId = new Map(options.map((o) => [o.value, o.label]));
  const result: Array<{ id: string; label: string }> = [];
  if (primary) result.push({ id: primary, label: byId.get(primary) ?? primary });
  additional.forEach((id) => {
    if (id) result.push({ id, label: byId.get(id) ?? id });
  });
  return result;
}
