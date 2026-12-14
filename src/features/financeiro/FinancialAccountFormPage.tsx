import { useRef } from 'react';
import { Controller } from 'react-hook-form';
import { FormErrorSummary } from './financial-account-form/FormErrorSummary';

import { PageState } from '../../components/states/PageState';
import { FormSection } from '../../components/layout';
import { CurrencyInput } from '../../shared/CurrencyInput';
import type { AnyFinanceiroModuleConfig } from './module-config';
import { GeneralInfoSection } from './financial-account-form/GeneralInfoSection';
import { TermsValueSection } from './financial-account-form/TermsValueSection';
import { PaymentSection } from './financial-account-form/PaymentSection';
import { RecurrenceSection } from './financial-account-form/RecurrenceSection';
import { RateioSection } from './financial-account-form/RateioSection';
import { SummarySidebar } from './financial-account-form/SummarySidebar';
import { fieldLabelClass, nativeCompactFieldClass, nativeFieldWithPaddingClass, nativeTextareaClass } from './financial-account-form/field-classes';
import { useFinancialAccountForm } from './financial-account-form/useFinancialAccountForm';
import { DuplicateAlertModal } from './financial-account-form/DuplicateAlertModal';
import { FaturaIndisponivelModal } from './financial-account-form/FaturaIndisponivelModal';
import { QuickLaunchModal } from '../../components/quick-launch/QuickLaunchButton';
import { HistoricoSection } from './financial-account-form/HistoricoSection';

export function FinancialAccountFormPage({
  config
}: {
  config: AnyFinanceiroModuleConfig;
}) {
  const form = useFinancialAccountForm(config);
  const {
    unsavedGuard, id, control, canEdit, loading, errorMessage, isLoadError, isSubmitting, saving, handleSubmit, onSubmit,
    pendingDuplicateValues, duplicateItems, createDespiteDuplicate, cancelDuplicateCheck,
    faturaIndisponivelMessage, confirmarProximaFatura, cancelarFaturaIndisponivel,
    gerarReembolso, setGerarReembolso, reembolsoData, clearReembolso, optionsLoadError,
    watchedValues, errors, fields
  } = form;
  const isReceita = config.tipo === 'receber';
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  // UX-W-19: seções secundárias recolhidas quando não há o que ver nelas; com erro, abrem.
  const rateioDividido = fields.length > 1;
  const detalhesPreenchidos = Boolean(
    watchedValues.numeroDocumento || watchedValues.observacao || watchedValues.valorDesconto || watchedValues.valorJuros || watchedValues.valorMulta
  );

  if (loading) return <PageState state="loading" title="Carregando lançamento..." />;
  if (errorMessage && id && !isSubmitting && isLoadError) return <PageState state="error" title="Falha ao carregar lançamento" subtitle={errorMessage} />;

  return (
    <div className="space-y-7 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-28 lg:pb-0">
      <div className="flex justify-end">
        <span
          className={`inline-flex w-fit items-center gap-2 rounded-full px-4 py-2 text-xs font-bold ${
            isReceita ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'
          }`}
        >
          {isReceita ? 'Entrada' : 'Saída'}
        </span>
      </div>

      {optionsLoadError ? (
        <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm font-medium text-on-surface">
          {optionsLoadError}
        </div>
      ) : null}

      {unsavedGuard.dialog}
      <form
        onSubmit={handleSubmit(onSubmit, () => {
          // Leva o usuário até o motivo: no celular o campo com erro pode estar fora da tela.
          window.setTimeout(() => {
            errorSummaryRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
            errorSummaryRef.current?.focus({ preventScroll: true });
          }, 0);
        })}
        {...unsavedGuard.formProps}
      >
        <FormErrorSummary ref={errorSummaryRef} errors={errors} />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          <div className="lg:col-span-7 space-y-8">
            <GeneralInfoSection form={form} personLabel={config.formPersonLabel ?? config.personLabel} personRole={config.personRole} />
            <PaymentSection form={form} />
            <TermsValueSection form={form} moduloLabel={isReceita ? 'receber' : 'pagar'} />
            <RecurrenceSection form={form} />

            <FormSection collapsible defaultOpen={rateioDividido} forceOpen={Boolean(errors.rateios)} title="Rateio por Centro de Custo" icon={<span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>pie_chart</span>}>
              <RateioSection form={form} />
            </FormSection>

            <FormSection collapsible defaultOpen={detalhesPreenchidos} forceOpen={Boolean(errors.numeroDocumento || errors.observacao)} title="Detalhes e Observações" icon={<span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>receipt_long</span>}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-2.5">
                  <label className={fieldLabelClass}>Nº Documento</label>
                  <Controller
                    control={control}
                    name="numeroDocumento"
                    render={({ field: { value, ...rest } }) => (
                      <input {...rest} value={value ?? ''} disabled={!canEdit} className={nativeFieldWithPaddingClass} placeholder="000.000" />
                    )}
                  />
                </div>
                <div className="space-y-2.5">
                  <label className={fieldLabelClass}>Desconto</label>
                  <Controller
                    control={control}
                    name="valorDesconto"
                    render={({ field }) => (
                      <CurrencyInput value={field.value} onChange={(val) => field.onChange(val ?? 0)} disabled={!canEdit} className={nativeCompactFieldClass} />
                    )}
                  />
                </div>
                <div className="space-y-2.5">
                  <label className={fieldLabelClass}>Juros</label>
                  <Controller
                    control={control}
                    name="valorJuros"
                    render={({ field }) => (
                      <CurrencyInput value={field.value} onChange={(val) => field.onChange(val ?? 0)} disabled={!canEdit} className={nativeCompactFieldClass} />
                    )}
                  />
                </div>
                <div className="space-y-2.5">
                  <label className={fieldLabelClass}>Multa</label>
                  <Controller
                    control={control}
                    name="valorMulta"
                    render={({ field }) => (
                      <CurrencyInput value={field.value} onChange={(val) => field.onChange(val ?? 0)} disabled={!canEdit} className={nativeCompactFieldClass} />
                    )}
                  />
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <label className={fieldLabelClass}>Observações</label>
                <Controller
                  control={control}
                  name="observacao"
                  render={({ field: { value, ...rest } }) => (
                    <textarea
                      {...rest}
                      value={value ?? ''}
                      rows={4}
                      disabled={!canEdit}
                      placeholder="Notas sobre o lançamento, notas fiscais, motivo do parcelamento..."
                      className={nativeTextareaClass}
                    />
                  )}
                />
              </div>
            </FormSection>

            {/* Reembolso por aqui só na criação (abre o lançamento rápido invertido, conta vinculada 1:1).
                Na edição o reembolso sai pelo ReembolsoModal (`reembolsos.criar`, em grupo) — são dois caminhos
                com regras diferentes; unificar depende de ARQ-02 (regra no backend). */}
            {!id ? (
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-on-surface/8 bg-surface-container px-5 py-4">
                <div>
                  <p className="text-sm font-bold text-on-surface">
                    {isReceita ? 'Gerar conta a pagar (reembolso)' : 'Gerar conta a receber (reembolso)'}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Após salvar, abre o lançamento rápido pré-preenchido com os dados invertidos.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gerarReembolso}
                  aria-label={isReceita ? 'Gerar conta a pagar como reembolso' : 'Gerar conta a receber como reembolso'}
                  onClick={() => setGerarReembolso((prev) => !prev)}
                  className={[
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 transition-colors',
                    gerarReembolso ? 'bg-primary border-transparent' : 'bg-on-surface/10 border-on-surface/25'
                  ].join(' ')}
                >
                  <span
                    className={[
                      'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                      gerarReembolso ? 'translate-x-5' : 'translate-x-0'
                    ].join(' ')}
                  />
                </button>
              </div>
            ) : null}
          </div>

          <SummarySidebar form={form} />
        </div>
      </form>

      {reembolsoData ? (
        <QuickLaunchModal
          initialValues={reembolsoData}
          isReembolso
          onClose={clearReembolso}
        />
      ) : null}

      <DuplicateAlertModal
        open={!!pendingDuplicateValues}
        loading={isSubmitting || saving}
        duplicates={duplicateItems ?? []}
        onConfirm={createDespiteDuplicate}
        onCancel={cancelDuplicateCheck}
      />

      <FaturaIndisponivelModal
        open={!!faturaIndisponivelMessage}
        loading={isSubmitting || saving}
        message={faturaIndisponivelMessage}
        onConfirm={confirmarProximaFatura}
        onCancel={cancelarFaturaIndisponivel}
      />

      {id && (
        <HistoricoSection
          id={id}
          tipoConta={config.tipo === 'receber' ? 'contasReceber' : 'contasPagar'}
        />
      )}
    </div>
  );
}
