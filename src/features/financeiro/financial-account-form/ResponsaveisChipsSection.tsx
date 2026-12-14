import { useEffect, useRef, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { ComboBox } from '../../../components/forms/ComboBox';
import { QuickAddPessoaModal } from '../../cadastros/quick-add/QuickAddPessoaModal';
import { CurrencyInput } from '../../../shared/CurrencyInput';
import { formatCurrencyBRL, redistributeCurrency, splitCurrencyEvenly, sumCurrency, toCentavos } from '../../../shared/currency';
import { fieldLabelClass, errorTextClass } from './field-classes';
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
  useEffect(() => {
    if (toCentavos(liquidoAnterior.current) === toCentavos(valorLiquido)) return;
    liquidoAnterior.current = valorLiquido;
    if (pagadoresValores.length > 0) setValue('responsaveisValores', [], { shouldValidate: false });
  }, [valorLiquido, pagadoresValores.length, setValue]);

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

      {/* Chips + valores por membro */}
      {allSelected.length > 0 && (
        <div className="space-y-1.5">
          {allSelected.map((chip, i) => (
            <div
              key={chip.id}
              className="flex items-center gap-2 rounded-xl border border-on-surface/8 bg-surface-container px-3 py-2"
            >
              <span className="flex-1 truncate text-xs font-medium text-on-surface">{chip.label}</span>

              {count > 1 && (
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
