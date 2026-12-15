import { useState } from 'react';
import { Controller } from 'react-hook-form';

import { CodigoPagamentoField } from '../../../components/pagamento/CodigoPagamentoField';
import { PagamentoBloco } from '../../../components/pagamento/PagamentoBloco';
import { DateInput } from '../../../components/forms/DateInput';
import { ComboBox } from '../../../components/forms/ComboBox';
import { FormSection } from '../../../components/layout';
import { QuickAddCartaoModal } from '../../cadastros/quick-add/QuickAddCartaoModal';
import { QuickAddContaBancariaModal } from '../../cadastros/quick-add/QuickAddContaBancariaModal';
import { QuickAddFormaPagamentoModal } from '../../cadastros/quick-add/QuickAddFormaPagamentoModal';
import { errorTextClass, fieldLabelClass } from './field-classes';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';

type QuickAddTarget = 'forma' | 'cartao' | 'conta' | null;

export function PaymentSection({ form }: { form: FinancialAccountFormApi }) {
  const {
    control,
    errors,
    canEdit,
    formaPagamentoBehavior,
    watchedValues,
    formaPagamentoOptions,
    cartaoOptions,
    contaBancariaOptions,
    setValue,
    reloadFormaPagamentoOptions,
    reloadCartaoOptions,
    reloadContaBancariaOptions,
    isPagar,
    pagamento
  } = form;

  const [quickAdd, setQuickAdd] = useState<QuickAddTarget>(null);

  function handleFormaSuccess(newId: string) {
    void reloadFormaPagamentoOptions().then(() => setValue('formaPagamentoId', newId));
  }

  function handleCartaoSuccess(newId: string) {
    void reloadCartaoOptions().then(() => setValue('cartaoId', newId));
  }

  function handleContaSuccess(newId: string) {
    void reloadContaBancariaOptions().then(() => setValue('contaBancariaId', newId));
  }

  return (
    <FormSection title="Configuração de Pagamento" icon={<span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>payments</span>}>
      {/* Colunas pela largura do card, não da janela: com o resumo ao lado, 3 colunas truncavam os selects (UX-W-01). */}
      <div className="@container">
      <div className="grid grid-cols-1 gap-6 @lg:grid-cols-2">
        <div className="space-y-2">
          <label className={fieldLabelClass}>Forma de pagamento</label>
          <Controller
            control={control}
            name="formaPagamentoId"
            render={({ field }) => (
              <div className="space-y-1">
                <div className={errors.formaPagamentoId ? 'rounded-xl ring-1 ring-error' : ''}>
                  <ComboBox
                    {...field}
                    aria-label="Forma de pagamento"
                    disabled={!canEdit}
                    onAddNew={canEdit ? () => setQuickAdd('forma') : undefined}
                  >
                    <option value="">Selecionar...</option>
                    {formaPagamentoOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </ComboBox>
                </div>
                {errors.formaPagamentoId ? <span className={errorTextClass}>{errors.formaPagamentoId.message}</span> : null}
              </div>
            )}
          />
        </div>

        {formaPagamentoBehavior.ehCartao ? (
          <div className="space-y-2">
            <label className={fieldLabelClass}>Cartão de crédito</label>
            <Controller
              control={control}
              name="cartaoId"
              render={({ field }) => (
                <ComboBox
                  {...field}
                  aria-label="Cartão de crédito"
                  disabled={!canEdit}
                  clearable
                  onAddNew={canEdit ? () => setQuickAdd('cartao') : undefined}
                >
                  <option value="">Selecionar cartão...</option>
                  {cartaoOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </ComboBox>
              )}
            />
          </div>
        ) : null}

        {!formaPagamentoBehavior.ehCartao && (formaPagamentoBehavior.baixarAutomaticamente || watchedValues.dataLiquidacao) ? (
          <div className="space-y-2">
            <label className={fieldLabelClass}>
              {formaPagamentoBehavior.baixarAutomaticamente ? 'Conta para baixa' : 'Conta de liquidação'}
            </label>
            <Controller
              control={control}
              name="contaBancariaId"
              render={({ field }) => (
                <div className="space-y-1">
                  <div className={errors.contaBancariaId ? 'rounded-xl ring-1 ring-error' : ''}>
                    <ComboBox
                      {...field}
                      aria-label="Conta bancária"
                      disabled={!canEdit}
                      clearable
                      onAddNew={canEdit ? () => setQuickAdd('conta') : undefined}
                    >
                      <option value="">Selecionar conta...</option>
                      {contaBancariaOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </ComboBox>
                  </div>
                  {errors.contaBancariaId ? <span className={errorTextClass}>{errors.contaBancariaId.message}</span> : null}
                </div>
              )}
            />
          </div>
        ) : null}

        {formaPagamentoBehavior.ehCartao ? (
          <div className="space-y-2">
            <label className={fieldLabelClass}>Data da compra</label>
            <Controller
              control={control}
              name="dataCompra"
              render={({ field }) => <DateInput mode="date" aria-label="Data da compra" value={field.value} onChange={field.onChange} disabled={!canEdit} />}
            />
          </div>
        ) : null}

        {formaPagamentoBehavior.baixarAutomaticamente && !formaPagamentoBehavior.ehCartao ? (
          <div className="space-y-2">
            <label className={fieldLabelClass}>Data da liquidação</label>
            <Controller
              control={control}
              name="dataLiquidacao"
              render={({ field }) => <DateInput mode="date" aria-label="Data da liquidação" value={field.value} onChange={field.onChange} disabled={!canEdit} />}
            />
          </div>
        ) : null}
      </div>

      {isPagar ? (
        <div className="mt-6 space-y-3">
          <Controller
            control={control}
            name="codigoPagamento"
            render={({ field }) => (
              <CodigoPagamentoField
                value={String(field.value ?? '')}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.codigoPagamento?.message}
                referencia={{ valor: watchedValues.valorOriginal, vencimento: watchedValues.dataVencimento }}
                inputClassName="h-10 rounded-xl border border-on-surface/12 bg-surface-container-lowest px-3 text-sm"
                labelClassName={fieldLabelClass}
              />
            )}
          />
          {pagamento?.codigoEfetivo ? <PagamentoBloco pagamento={pagamento} /> : null}
        </div>
      ) : null}

      </div>

      <QuickAddFormaPagamentoModal open={quickAdd === 'forma'} onClose={() => setQuickAdd(null)} onSuccess={handleFormaSuccess} />
      <QuickAddCartaoModal open={quickAdd === 'cartao'} onClose={() => setQuickAdd(null)} onSuccess={handleCartaoSuccess} />
      <QuickAddContaBancariaModal open={quickAdd === 'conta'} onClose={() => setQuickAdd(null)} onSuccess={handleContaSuccess} />
    </FormSection>
  );
}
