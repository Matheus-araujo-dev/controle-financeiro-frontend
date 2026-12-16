import { useEffect, useState } from 'react';
import { Controller } from 'react-hook-form';

import { CurrencyInput } from '../../../shared/CurrencyInput';
import { DateInput } from '../../../components/forms/DateInput';
import { FormSection } from '../../../components/layout';
import { errorTextClass, fieldLabelClass, nativeCompactFieldClass, nativeFieldWithPaddingClass } from './field-classes';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';
import { handleIntegerPaste, parseIntegerInput, preventScientificNotation } from '../../../shared/number-input';
import { formatCurrencyBRL, roundCurrency } from '../../../shared/currency';

type TermsValueSectionProps = {
  form: FinancialAccountFormApi;
  moduloLabel?: string;
};

type ParcelamentoMode = 'total' | 'parcela';

export function TermsValueSection({ form, moduloLabel = 'pagar' }: TermsValueSectionProps) {
  const { id, control, errors, canEdit, watchedValues, setValue, formaPagamentoBehavior, grupoParcelamentoId, numeroParcela } = form;
  const [jaLiquidada, setJaLiquidada] = useState(false);
  const [parcelamentoMode, setParcelamentoMode] = useState<ParcelamentoMode>('total');
  // UX-W-25: no modo "valor da parcela" a parcela digitada é a referência; mudar a quantidade
  // recalcula o total (antes a parcela era derivada do total e "mudava sozinha").
  const [parcelaFixa, setParcelaFixa] = useState<number | null>(null);

  const ehCartao = formaPagamentoBehavior.ehCartao;

  function handleToggleLiquidada(valor: boolean) {
    setJaLiquidada(valor);
    if (valor) {
      const dataAtual = watchedValues.dataVencimento;
      if (dataAtual) setValue('dataLiquidacao', dataAtual);
    } else {
      setValue('dataLiquidacao', '');
    }
  }

  useEffect(() => {
    if (id) return;
    if (ehCartao) {
      setJaLiquidada(false);
      setValue('dataLiquidacao', '');
      return;
    }
    const novoEstado = formaPagamentoBehavior.baixarAutomaticamente;
    setJaLiquidada(novoEstado);
    if (novoEstado) {
      const dataAtual = watchedValues.dataVencimento;
      if (dataAtual) setValue('dataLiquidacao', dataAtual);
    } else {
      setValue('dataLiquidacao', '');
    }
  }, [watchedValues.formaPagamentoId]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleDataChange(novaData: string, fieldOnChange: (v: string) => void) {
    fieldOnChange(novaData);
    if (jaLiquidada) {
      setValue('dataLiquidacao', novaData);
    }
  }

  const labelData = jaLiquidada
    ? moduloLabel === 'receber' ? 'Data de Recebimento' : 'Data de Liquidação'
    : 'Data Vencimento';

  const toggleLabel = moduloLabel === 'receber' ? 'Já recebida?' : 'Já liquidada?';

  const qtdParcelas = watchedValues.quantidadeParcelas ?? 1;
  const valorOriginal = watchedValues.valorOriginal ?? 0;
  const valorParcela = qtdParcelas > 0 ? valorOriginal / qtdParcelas : 0;
  // Conta gravada que é uma parcela (de compra no cartão, importação ou parcelamento manual): o valor
  // gravado já é o da parcela. Mostra os fatos (parcela N de M, valor da parcela, total) sem o ÷/×,
  // que só serve para dividir ou multiplicar no lançamento manual.
  const ehParcelaGravada = Boolean(id) && (qtdParcelas > 1 || Boolean(grupoParcelamentoId));

  function handleValorOriginalChange(val: number | null) {
    setValue('valorOriginal', val ?? 0);
  }

  useEffect(() => {
    if (parcelamentoMode !== 'parcela' || parcelaFixa === null || qtdParcelas <= 1) return;
    const total = roundCurrency(parcelaFixa * qtdParcelas);
    if (total !== valorOriginal) setValue('valorOriginal', total);
  }, [qtdParcelas]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleModeChange(mode: ParcelamentoMode) {
    setParcelamentoMode(mode);
    setParcelaFixa(mode === 'parcela' ? roundCurrency(valorParcela) : null);
  }

  function handleValorParcelaChange(val: number | null) {
    const parcela = val ?? 0;
    setParcelaFixa(parcela);
    // 16,67 × 6 = 100.02000000000001 em float: o total vai arredondado em centavos.
    setValue('valorOriginal', roundCurrency(parcela * qtdParcelas));
  }

  return (
    <FormSection title="Prazos e Valor" icon={<span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>calendar_month</span>}>
      {!id && !ehCartao ? (
        <div className="mb-4 flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={jaLiquidada}
            onClick={() => handleToggleLiquidada(!jaLiquidada)}
            className={[
              'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 transition-colors',
              jaLiquidada ? 'bg-primary border-transparent' : 'bg-on-surface/10 border-on-surface/25',
            ].join(' ')}
          >
            <span
              className={[
                'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                jaLiquidada ? 'translate-x-5' : 'translate-x-0',
              ].join(' ')}
            />
          </button>
          <span className="text-sm text-on-surface-variant">{toggleLabel}</span>
          {jaLiquidada ? (
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
              {moduloLabel === 'receber' ? 'Recebida' : 'Liquidada'}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* UX-W-01: datas lado a lado só com largura para "dd/mm/aaaa" inteiro (container query). */}
      <div className="@container">
      <div className="grid grid-cols-1 gap-4 @sm:grid-cols-2 md:gap-6">
        {!ehCartao ? (
          <div className="space-y-2.5">
            <label className={fieldLabelClass}>Data Emissão</label>
            <Controller
              control={control}
              name="dataEmissao"
              render={({ field }) => <DateInput mode="date" aria-label="Data de emissão" value={field.value} onChange={field.onChange} disabled={!canEdit} />}
            />
            {errors.dataEmissao ? <span className={errorTextClass}>{errors.dataEmissao.message}</span> : null}
          </div>
        ) : null}

        {!ehCartao ? (
          <div className="space-y-2.5">
            <label className={[fieldLabelClass, jaLiquidada ? 'text-primary' : ''].join(' ')}>{labelData}</label>
            <Controller
              control={control}
              name="dataVencimento"
              render={({ field }) => (
                <div className={errors.dataVencimento ? 'rounded-xl ring-1 ring-error' : ''}>
                  <DateInput
                    mode="date"
                    aria-label={labelData}
                    value={field.value}
                    onChange={(v) => handleDataChange(v, field.onChange)}
                    disabled={!canEdit}
                  />
                </div>
              )}
            />
            {errors.dataVencimento ? <span className={errorTextClass}>{errors.dataVencimento.message}</span> : null}
          </div>
        ) : null}

        {ehParcelaGravada ? (
          <>
            <div className="space-y-2.5">
              <label className={fieldLabelClass}>Parcela</label>
              <p aria-label="Parcela" className={`${nativeFieldWithPaddingClass} flex items-center`}>
                {numeroParcela ?? 1} de {qtdParcelas}
              </p>
            </div>
            <div className="space-y-2.5">
              <label className={fieldLabelClass}>Valor da parcela</label>
              <Controller
                control={control}
                name="valorOriginal"
                render={({ field }) => (
                  <CurrencyInput aria-label="Valor da parcela" value={field.value} onChange={handleValorOriginalChange} disabled={!canEdit} className={nativeCompactFieldClass} />
                )}
              />
              {errors.valorOriginal ? <span className={errorTextClass}>{errors.valorOriginal.message}</span> : null}
              {qtdParcelas > 1 ? (
                <p className="text-[11px] text-on-surface-variant/70">
                  Total da compra: {formatCurrencyBRL(roundCurrency(valorOriginal * qtdParcelas))} ({qtdParcelas} × {formatCurrencyBRL(valorOriginal)})
                </p>
              ) : null}
            </div>
          </>
        ) : (
        <>
        <div className="space-y-2.5">
          <label className={fieldLabelClass}>Parcelas</label>
          <Controller
            control={control}
            name="quantidadeParcelas"
            render={({ field }) => (
              <input
                name={field.name}
                ref={field.ref}
                aria-label="Parcelas"
                inputMode="numeric"
                value={String(field.value ?? 1)}
                onBlur={field.onBlur}
                onKeyDown={preventScientificNotation}
                onPaste={handleIntegerPaste}
                onChange={(event) => field.onChange(parseIntegerInput(event.target.value))}
                disabled={Boolean(id) || watchedValues.ehRecorrente || !canEdit}
                className={`${nativeFieldWithPaddingClass} ${errors.quantidadeParcelas ? 'ring-1 ring-error' : ''}`}
              />
            )}
          />
          {errors.quantidadeParcelas ? <span className={errorTextClass}>{errors.quantidadeParcelas.message}</span> : null}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <label className={fieldLabelClass}>{parcelamentoMode === 'parcela' && qtdParcelas > 1 ? 'Valor Parcela' : qtdParcelas > 1 ? 'Valor Total' : 'Valor'}</label>
            {qtdParcelas > 1 ? (
              <div className="ml-auto flex rounded-lg border border-on-surface/10 bg-surface-container p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => handleModeChange('total')}
                  className={['tap-44 rounded-md px-2.5 py-1 transition-colors', parcelamentoMode === 'total' ? 'bg-primary/20 text-primary' : 'text-on-surface-variant hover:text-on-surface'].join(' ')}
                  title={`Total ÷ ${qtdParcelas}x`}
                >
                  ÷{qtdParcelas}
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('parcela')}
                  className={['tap-44 rounded-md px-2.5 py-1 transition-colors', parcelamentoMode === 'parcela' ? 'bg-primary/20 text-primary' : 'text-on-surface-variant hover:text-on-surface'].join(' ')}
                  title={`Parcela × ${qtdParcelas}x`}
                >
                  ×{qtdParcelas}
                </button>
              </div>
            ) : null}
          </div>
          {parcelamentoMode === 'total' || qtdParcelas <= 1 ? (
            <Controller
              control={control}
              name="valorOriginal"
              render={({ field }) => (
                <CurrencyInput aria-label={qtdParcelas > 1 ? 'Valor total' : 'Valor'} value={field.value} onChange={handleValorOriginalChange} disabled={!canEdit} className={nativeCompactFieldClass} />
              )}
            />
          ) : (
            <CurrencyInput aria-label="Valor da parcela" value={parcelaFixa ?? valorParcela} onChange={handleValorParcelaChange} disabled={!canEdit} className={nativeCompactFieldClass} />
          )}
          {errors.valorOriginal ? <span className={errorTextClass}>{errors.valorOriginal.message}</span> : null}
          {qtdParcelas > 1 ? (
            <p className="text-[11px] text-on-surface-variant/70">
              {parcelamentoMode === 'total'
                ? `Parcela: ${formatCurrencyBRL(valorParcela)}`
                : `Total: ${formatCurrencyBRL(valorOriginal)}`}
            </p>
          ) : null}
        </div>
        </>
        )}
      </div>
      </div>
    </FormSection>
  );
}
