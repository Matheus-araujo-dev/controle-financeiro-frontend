import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormActionPanel } from '../../../components/forms/FormPrimitives';
import { Button } from '../../../components/ui/Button';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';
import type { CancelarContaPagarPayload, CriarReembolsoResponse } from '../../../types/financeiro';
import { ReembolsoModal } from './ReembolsoModal';

type SummarySidebarProps = {
  form: FinancialAccountFormApi;
};

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'warning';
  onConfirm: () => void;
} | null;

function ConfirmDialog({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
  if (!state) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${state.tone === 'danger' ? 'bg-error/12 text-error' : 'bg-warning/12 text-warning'}`}>
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">{state.title}</h3>
            <p className="mt-1 text-sm text-on-surface-variant">{state.message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button
            type="button"
            variant={state.tone === 'danger' ? 'danger' : 'secondary'}
            onClick={() => {
              state.onConfirm();
              onClose();
            }}
          >
            {state.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RecorrenciaCancelDialog({
  open,
  onClose,
  onCancelarApenas,
  onCancelarEPausar
}: {
  open: boolean;
  onClose: () => void;
  onCancelarApenas: () => void;
  onCancelarEPausar: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-error/12 text-error">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>repeat</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Cancelar lancamento recorrente</h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Este lancamento esta vinculado a uma recorrencia ativa. Deseja pausar a recorrencia para que novas contas nao sejam geradas?
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="button" variant="secondary" onClick={onCancelarApenas}>
            Nao, manter recorrencia
          </Button>
          <Button type="button" variant="danger" onClick={onCancelarEPausar}>
            Sim, pausar recorrencia
          </Button>
        </div>
      </div>
    </div>
  );
}

function ParcelasCancelDialog({
  open,
  numeroParcela,
  totalParcelas,
  onClose,
  onCancelarApenas,
  onCancelarFuturas
}: {
  open: boolean;
  numeroParcela?: number;
  totalParcelas: number;
  onClose: () => void;
  onCancelarApenas: () => void;
  onCancelarFuturas: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-error/12 text-error">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>payments</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Cancelar parcela</h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Este titulo faz parte de um parcelamento{numeroParcela && totalParcelas > 1 ? ` (parcela ${numeroParcela} de ${totalParcelas})` : ''}. Deseja cancelar apenas este registro ou cancelar em cascata as parcelas seguintes ainda pendentes?
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="button" variant="secondary" onClick={onCancelarApenas}>
            Apenas esta parcela
          </Button>
          <Button type="button" variant="danger" onClick={onCancelarFuturas}>
            Cancelar em cascata
          </Button>
        </div>
      </div>
    </div>
  );
}


function RecorrenciaEscopoDialog({
  open,
  onClose,
  onApenas,
  onAlterarFuturas
}: {
  open: boolean;
  onClose: () => void;
  onApenas: () => void;
  onAlterarFuturas: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>repeat</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Atualizar lançamento recorrente</h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Este lançamento pertence a uma recorrência ativa. Deseja atualizar apenas esta ocorrência ou esta e todas as futuras?
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="button" variant="secondary" onClick={onApenas}>
            Apenas esta
          </Button>
          <Button type="button" variant="primary" onClick={onAlterarFuturas}>
            Esta e as futuras
          </Button>
        </div>
      </div>
    </div>
  );
}

function PlannedPurchaseCancelDialog({
  open,
  onClose,
  onKeepPlanning,
  onCancelPlanning
}: {
  open: boolean;
  onClose: () => void;
  onKeepPlanning: () => void;
  onCancelPlanning: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-warning/12 text-warning">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>sync_problem</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Cancelar titulo originado de compra planejada</h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Esta conta nasceu de uma compra planejada. Ao cancelar o titulo, voce pode cancelar tambem o planejamento ou devolver a compra ao status planejada.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="button" variant="secondary" onClick={onKeepPlanning}>
            Nao, manter planejamento
          </Button>
          <Button type="button" variant="danger" onClick={onCancelPlanning}>
            Sim, cancelar planejamento
          </Button>
        </div>
      </div>
    </div>
  );
}

function ContaVinculadaCancelDialog({
  open,
  onClose,
  onCancelarSoEsta,
  onCancelarAmbas
}: {
  open: boolean;
  onClose: () => void;
  onCancelarSoEsta: () => void;
  onCancelarAmbas: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-error/12 text-error">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>link_off</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Conta vinculada (reembolso)</h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Este lançamento possui uma conta vinculada. Deseja cancelar também a conta vinculada?
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>Voltar</Button>
          <Button type="button" variant="secondary" onClick={onCancelarSoEsta}>Não, só esta</Button>
          <Button type="button" variant="danger" onClick={onCancelarAmbas}>Sim, cancelar ambas</Button>
        </div>
      </div>
    </div>
  );
}

function ContaVinculadaPropagateDialog({
  open,
  diff,
  loading,
  error,
  onClose,
  onPropagar,
  onDismiss
}: {
  open: boolean;
  diff: Array<{ key: string; label: string; from: string; to: string }>;
  loading: boolean;
  error?: string;
  onClose: () => void;
  onPropagar: () => void;
  onDismiss: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>sync_alt</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Propagar alterações à conta vinculada?</h3>
            <p className="mt-1 text-sm text-on-surface-variant">Os seguintes campos foram alterados. Deseja aplicar as mesmas alterações na conta vinculada (reembolso)?</p>
          </div>
        </div>
        <div className="mb-6 space-y-2">
          {diff.map((item) => (
            <div key={item.key} className="rounded-xl border border-white/8 bg-surface-container px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">{item.label}</p>
              <div className="mt-1 flex items-center gap-2 text-sm">
                <span className="text-on-surface-variant line-through">{item.from}</span>
                <span className="material-symbols-outlined text-sm text-primary">arrow_forward</span>
                <span className="font-semibold text-on-surface">{item.to}</span>
              </div>
            </div>
          ))}
        </div>
        {error ? (
          <p role="alert" className="mb-4 rounded-xl border border-error/20 bg-error/10 px-4 py-3 text-sm font-semibold text-error">
            Não foi possível atualizar a conta vinculada: {error}
          </p>
        ) : null}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>Voltar</Button>
          <Button type="button" variant="secondary" onClick={onDismiss} disabled={loading}>Não propagar</Button>
          <Button type="button" variant="primary" onClick={onPropagar} loading={loading} disabled={loading}>Sim, propagar</Button>
        </div>
      </div>
    </div>
  );
}

function FaturaItemCancelDialog({
  open,
  onClose,
  onRemover,
  onEstornar
}: {
  open: boolean;
  onClose: () => void;
  onRemover: () => void;
  onEstornar: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-safe-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-surface-container-low p-7 shadow-2xl">
        <div className="mb-6 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-error/12 text-error">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>credit_card_off</span>
          </div>
          <div>
            <h3 className="font-headline text-lg font-bold text-on-surface">Cancelar lançamento em fatura</h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Este lançamento está vinculado a uma fatura de cartão. Como deseja proceder?
            </p>
          </div>
        </div>
        <div className="mb-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={onRemover}
            className="flex items-start gap-3 rounded-2xl border border-error/20 bg-error/6 p-4 text-left transition-colors hover:bg-error/10"
          >
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-xl text-error" style={{ fontVariationSettings: "'FILL' 1" }}>delete</span>
            <div>
              <p className="font-semibold text-on-surface">Remover da fatura</p>
              <p className="mt-0.5 text-xs text-on-surface-variant">Lançamento errado — exclui o item da fatura como se nunca tivesse sido lançado.</p>
            </div>
          </button>
          <button
            type="button"
            onClick={onEstornar}
            className="flex items-start gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container/60 p-4 text-left transition-colors hover:bg-surface-container"
          >
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-xl text-on-surface-variant" style={{ fontVariationSettings: "'FILL' 1" }}>undo</span>
            <div>
              <p className="font-semibold text-on-surface">Lançar estorno</p>
              <p className="mt-0.5 text-xs text-on-surface-variant">A compra aconteceu mas foi devolvida — registra um estorno no valor da fatura.</p>
            </div>
          </button>
        </div>
        <div className="flex justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>Voltar</Button>
        </div>
      </div>
    </div>
  );
}

type CancelStep = 'compraPlanejada' | 'recorrencia' | 'parcelas';

export function SummarySidebar({ form }: SummarySidebarProps) {
  const navigate = useNavigate();
  const {
    id,
    isSubmitting,
    saving,
    actionLoading,
    isValid,
    valorLiquido,
    watchedValues,
    detailStatus,
    detailFaturaStatus,
    faturaLocked,
    errorMessage,
    onCancel,
    cancelar,
    removerDaFatura,
    estornar,
    origemCompraPlanejadaId,
    savedOrigins,
    grupoParcelamentoId,
    numeroParcela,
    totalRateios,
    pendingValues,
    onConfirmApenas,
    onConfirmAlterarFuturas,
    clearPendingScope,
    contaVinculada,
    grupoReembolsoId,
    grupoReembolso,
    grupoResponsaveisId,
    grupoResponsaveis,
    isPagar,
    pessoaOptions,
    formaPagamentoOptions,
    pendingPropagation,
    propagationError,
    propagarParaVinculada,
    dismissPropagation
  } = form;
  const submitBusy = isSubmitting || Boolean(saving);
  const showSubmitError = Boolean(errorMessage) && !submitBusy;

  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [reembolsoModalOpen, setReembolsoModalOpen] = useState(false);
  const [reembolsoResult, setReembolsoResult] = useState<CriarReembolsoResponse | null>(null);
  const [faturaItemCancelOpen, setFaturaItemCancelOpen] = useState(false);
  // Fluxo de cancelamento: cada característica da conta (compra planejada, recorrência, parcelas)
  // gera uma pergunta; as respostas se acumulam e o cancelamento só é enviado no fim.
  const [cancelFlow, setCancelFlow] = useState<{ etapas: CancelStep[]; options: CancelarContaPagarPayload } | null>(null);
  const etapaCancelamento = cancelFlow?.etapas[0];
  const [scopeSubmitting, setScopeSubmitting] = useState(false);
  const [pendingCancelOptions, setPendingCancelOptions] = useState<CancelarContaPagarPayload | null>(null);
  const [contaVinculadaCancelOpen, setContaVinculadaCancelOpen] = useState(false);

  function iniciarCancelamento(options?: CancelarContaPagarPayload) {
    if (contaVinculada) {
      setPendingCancelOptions(options ?? null);
      setContaVinculadaCancelOpen(true);
    } else {
      void cancelar(options);
    }
  }

  function continuarFluxoCancelamento() {
    const etapas: CancelStep[] = [];
    if (hasPlannedPurchaseOrigin) etapas.push('compraPlanejada');
    if (hasRecorrenciaOrigin) etapas.push('recorrencia');
    if (temParcelasSeguintes) etapas.push('parcelas');
    if (etapas.length > 0) {
      setCancelFlow({ etapas, options: {} });
      return;
    }
    setConfirm({
      title: 'Confirmar Cancelamento',
      message: 'Tem certeza que deseja cancelar este lançamento? Esta ação não pode ser desfeita.',
      confirmLabel: 'Sim, cancelar',
      tone: 'danger',
      onConfirm: () => iniciarCancelamento()
    });
  }

  const valorOriginal = Number(watchedValues.valorOriginal) || 0;
  const valorDesconto = Number(watchedValues.valorDesconto) || 0;
  const valorJurosMulta = (Number(watchedValues.valorJuros) || 0) + (Number(watchedValues.valorMulta) || 0);
  const hasPlannedPurchaseOrigin = Boolean(origemCompraPlanejadaId);
  // Estado salvo, não o toggle do formulário: ligar "recorrente" sem salvar não cria recorrência a pausar.
  const hasRecorrenciaOrigin = Boolean(id) && Boolean(savedOrigins?.ehRecorrente);

  function responderEtapaCancelamento(resposta: CancelarContaPagarPayload) {
    if (!cancelFlow) return;
    const options = { ...cancelFlow.options, ...resposta };
    const [, ...restantes] = cancelFlow.etapas;
    if (restantes.length > 0) {
      setCancelFlow({ etapas: restantes, options });
      return;
    }
    setCancelFlow(null);
    iniciarCancelamento(options);
  }
  // Parcelado com parcelas seguintes: pergunta se cancela apenas esta ou em cascata (inclusive a parcela 1)
  const totalParcelas = Number(watchedValues.quantidadeParcelas) || 0;
  const temParcelasSeguintes = Boolean(grupoParcelamentoId) && (totalParcelas <= 1 || (numeroParcela ?? 1) < totalParcelas);

  return (
    <div className="space-y-8 lg:col-span-5">
      <div className="fixed left-4 right-4 bottom-safe-18 z-40 lg:hidden">
        {showSubmitError ? (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-error/20 bg-error/10 px-3 py-2.5 text-error backdrop-blur-xl">
            <span className="material-symbols-outlined text-sm shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
            <p className="text-xs font-bold">{errorMessage}</p>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-surface-container-low/95 px-4 py-3 shadow-[0_-4px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Valor Liquido</p>
            <p className="truncate text-xl font-black" style={{ color: 'var(--color-primary)' }}>
              {formatCurrencyBRL(valorLiquido)}
            </p>
          </div>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="shrink-0 rounded-xl"
            disabled={submitBusy}
            loading={submitBusy}
          >
            {id && id !== 'novo' ? 'Atualizar' : 'Confirmar'}
          </Button>
        </div>
      </div>

      <FormActionPanel
        title="Pronto para salvar?"
        eyebrow="Resumo Financeiro"
        submitLabel={id && id !== 'novo' ? 'Atualizar Lançamento' : 'Confirmar Lançamento'}
        submitDisabled={submitBusy}
        submitting={submitBusy}
        error={errorMessage}
        onCancel={onCancel}
        cancelLabel="Descartar Alterações"
        items={[
          { label: 'Valor Liquido', value: formatCurrencyBRL(valorLiquido), accent: true },
          { label: 'Valor Original', value: formatCurrencyBRL(valorOriginal) },
          { label: 'Desconto', value: formatCurrencyBRL(valorDesconto) },
          { label: 'Juros / Multa', value: formatCurrencyBRL(valorJurosMulta) },
          { label: 'Total Rateado', value: formatCurrencyBRL(totalRateios), accent: Math.abs(totalRateios - valorLiquido) < 0.01 },
          { label: 'Parcelas', value: watchedValues.quantidadeParcelas || 1 }
        ]}
      >
        <div className="space-y-3">
          {contaVinculada ? (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>link</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-primary">Conta Vinculada</span>
              </div>
              <p className="text-sm font-bold text-on-surface leading-snug">{contaVinculada.descricao}</p>
              <p className="text-xs text-on-surface-variant">
                {contaVinculada.tipo === 'Pagar' ? 'A pagar' : 'A receber'} · {formatCurrencyBRL(contaVinculada.valorLiquido)} · venc. {formatDateBR(contaVinculada.dataVencimento)}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full rounded-xl text-xs"
                onClick={() => navigate(`${contaVinculada.tipo === 'Pagar' ? '/contas-pagar' : '/contas-receber'}/${contaVinculada.id}`)}
              >
                Ver conta vinculada
              </Button>
            </div>
          ) : null}

          {/* Grupo de membros — mostra quando conta é parte de um grupo criado com multi-membro */}
          {grupoResponsaveis ? (
            <div className="rounded-2xl border border-tertiary/20 bg-tertiary/5 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-tertiary" style={{ fontVariationSettings: "'FILL' 1" }}>group</span>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-tertiary">Grupo de Membros</span>
                </div>
                <span className="text-[10px] font-bold text-tertiary/70">{grupoResponsaveis.contas.length} conta{grupoResponsaveis.contas.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="space-y-1.5">
                {grupoResponsaveis.contas.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/6"
                    onClick={() => navigate(`${isPagar ? '/contas-pagar' : '/contas-receber'}/${c.id}`)}
                  >
                    <span className="truncate text-on-surface font-medium">{c.pessoaNome}</span>
                    <span className="shrink-0 ml-2 font-mono text-on-surface-variant">{formatCurrencyBRL(c.valorLiquido)}</span>
                  </button>
                ))}
                {grupoResponsaveis.contas.length > 4 && (
                  <p className="text-[10px] text-on-surface-variant/60 px-2">
                    + {grupoResponsaveis.contas.length - 4} contas
                  </p>
                )}
              </div>
              <p className="text-xs text-tertiary/70 font-semibold text-right">
                Total: {formatCurrencyBRL(grupoResponsaveis.contas.reduce((s, c) => s + c.valorLiquido, 0))}
              </p>
            </div>
          ) : null}

          {/* Grupo de reembolso — mostra quando há reembolso gerado */}
          {grupoReembolso ? (
            <div className="rounded-2xl border border-secondary/20 bg-secondary/5 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-secondary" style={{ fontVariationSettings: "'FILL' 1" }}>receipt_long</span>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">Reembolso Gerado</span>
                </div>
                <span className="text-[10px] font-bold text-secondary/70">{grupoReembolso.contas.length} conta{grupoReembolso.contas.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="space-y-1.5">
                {grupoReembolso.contas.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/6"
                    onClick={() => navigate(`/contas-receber/${c.id}`)}
                  >
                    <span className="truncate text-on-surface font-medium">{c.pessoaNome}</span>
                    <span className="shrink-0 ml-2 font-mono text-on-surface-variant">{formatCurrencyBRL(c.valorLiquido)}</span>
                  </button>
                ))}
                {grupoReembolso.contas.length > 4 && (
                  <p className="text-[10px] text-on-surface-variant/60 px-2">
                    + {grupoReembolso.contas.length - 4} contas
                  </p>
                )}
              </div>
              <p className="text-xs text-secondary/70 font-semibold text-right">
                Total: {formatCurrencyBRL(grupoReembolso.contas.reduce((s, c) => s + c.valorLiquido, 0))}
              </p>
            </div>
          ) : null}

          {/* Card de resultado após criar reembolso */}
          {reembolsoResult ? (
            <div className="rounded-2xl border border-primary/20 bg-primary/6 p-4 space-y-2">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-primary">Reembolso criado</span>
              </div>
              <p className="text-sm text-on-surface">
                {reembolsoResult.contasReceber.length} conta{reembolsoResult.contasReceber.length !== 1 ? 's' : ''} a receber gerada{reembolsoResult.contasReceber.length !== 1 ? 's' : ''}.
              </p>
              <p className="text-xs text-on-surface-variant">
                Total: {formatCurrencyBRL(reembolsoResult.contasReceber.reduce((s, c) => s + c.valorLiquido, 0))}
              </p>
            </div>
          ) : null}

          {faturaLocked ? (
            <div className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning/8 px-3 py-2.5 text-warning">
              <span className="material-symbols-outlined text-sm shrink-0 mt-0.5" style={{ fontVariationSettings: "'FILL' 1" }}>lock</span>
              <p className="text-xs font-bold leading-snug">
                Fatura {detailFaturaStatus === 'PAGA' ? 'liquidada' : 'fechada'}. Edição e estorno bloqueados.
              </p>
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            {/* Botão "Gerar Reembolso" — só para ContasPagar sem reembolso existente */}
            {isPagar && id && id !== 'novo' && !grupoReembolsoId && !reembolsoResult &&
              (detailStatus === 'PENDENTE' || detailStatus === 'VENCIDA' || detailStatus === 'EM_FATURA' || detailStatus === 'LIQUIDADA') ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full rounded-2xl font-bold gap-2 border-primary/30! text-primary!"
                onClick={() => setReembolsoModalOpen(true)}
              >
                <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>receipt_long</span>
                Gerar Reembolso
              </Button>
            ) : null}

            {id && !faturaLocked && (detailStatus === 'PENDENTE' || detailStatus === 'VENCIDA' || detailStatus === 'FUTURO' || detailStatus === 'EM_FATURA') ? (
              <Button
                type="button"
                variant="danger"
                size="lg"
                className="w-full rounded-2xl font-bold"
                disabled={actionLoading}
                loading={actionLoading}
                onClick={() => {
                  if (detailStatus === 'EM_FATURA') {
                    setFaturaItemCancelOpen(true);
                    return;
                  }
                  continuarFluxoCancelamento();
                }}
              >
                Cancelar Título
              </Button>
            ) : null}

            {isPagar && id && detailStatus === 'CANCELADA' && watchedValues.cartaoId && !faturaLocked ? (
              <Button
                type="button"
                variant="danger"
                size="lg"
                disabled={actionLoading}
                onClick={() => setConfirm({
                  title: 'Remover estorno da fatura',
                  message: 'Esta ação exclui definitivamente o lançamento cancelado, suas parcelas futuras e os reembolsos associados ainda não recebidos. O crédito deixará de compor a fatura. Deseja continuar?',
                  confirmLabel: 'Sim, remover',
                  tone: 'danger',
                  onConfirm: () => void removerDaFatura()
                })}
              >
                Remover estorno da fatura
              </Button>
            ) : null}

            {id && detailStatus === 'LIQUIDADA' && !faturaLocked ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full rounded-2xl border-warning/30! text-warning! font-bold"
                disabled={actionLoading}
                loading={actionLoading}
                onClick={() =>
                  setConfirm({
                    title: 'Estornar Liquidacao',
                    message: 'Deseja reverter o pagamento deste titulo?',
                    confirmLabel: 'Sim, estornar',
                    tone: 'warning',
                    onConfirm: () => void estornar()
                  })
                }
              >
                Estornar Pagamento
              </Button>
            ) : null}
          </div>
        </div>
      </FormActionPanel>

      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
      <FaturaItemCancelDialog
        open={faturaItemCancelOpen}
        onClose={() => setFaturaItemCancelOpen(false)}
        onRemover={() => {
          setFaturaItemCancelOpen(false);
          void removerDaFatura?.();
        }}
        onEstornar={() => {
          setFaturaItemCancelOpen(false);
          continuarFluxoCancelamento();
        }}
      />
      <RecorrenciaCancelDialog
        open={etapaCancelamento === 'recorrencia'}
        onClose={() => setCancelFlow(null)}
        onCancelarApenas={() => responderEtapaCancelamento({ pausarRecorrenciaRelacionada: false })}
        onCancelarEPausar={() => responderEtapaCancelamento({ pausarRecorrenciaRelacionada: true })}
      />
      <PlannedPurchaseCancelDialog
        open={etapaCancelamento === 'compraPlanejada'}
        onClose={() => setCancelFlow(null)}
        onKeepPlanning={() => responderEtapaCancelamento({ cancelarPlanejamentoRelacionado: false })}
        onCancelPlanning={() => responderEtapaCancelamento({ cancelarPlanejamentoRelacionado: true })}
      />
      <ParcelasCancelDialog
        open={etapaCancelamento === 'parcelas'}
        numeroParcela={numeroParcela}
        totalParcelas={totalParcelas}
        onClose={() => setCancelFlow(null)}
        onCancelarApenas={() => responderEtapaCancelamento({ cancelarParcelasFuturas: false })}
        onCancelarFuturas={() => responderEtapaCancelamento({ cancelarParcelasFuturas: true })}
      />
      <ContaVinculadaCancelDialog
        open={contaVinculadaCancelOpen}
        onClose={() => setContaVinculadaCancelOpen(false)}
        onCancelarSoEsta={() => {
          setContaVinculadaCancelOpen(false);
          void cancelar(pendingCancelOptions ?? undefined);
        }}
        onCancelarAmbas={() => {
          setContaVinculadaCancelOpen(false);
          void cancelar({ ...(pendingCancelOptions ?? {}), cancelarContaVinculada: true });
        }}
      />
      <ContaVinculadaPropagateDialog
        open={pendingPropagation !== null}
        diff={pendingPropagation?.diff ?? []}
        loading={actionLoading}
        error={propagationError}
        onClose={() => { /* mantém aberto, só fecha com dismiss ou propagar */ }}
        onPropagar={() => void propagarParaVinculada()}
        onDismiss={dismissPropagation}
      />
      <RecorrenciaEscopoDialog
        open={pendingValues !== null && !scopeSubmitting}
        onClose={clearPendingScope}
        onApenas={() => {
          setScopeSubmitting(true);
          void onConfirmApenas().finally(() => setScopeSubmitting(false));
        }}
        onAlterarFuturas={() => {
          setScopeSubmitting(true);
          void onConfirmAlterarFuturas().finally(() => setScopeSubmitting(false));
        }}
      />
      {id && id !== 'novo' && (
        <ReembolsoModal
          open={reembolsoModalOpen}
          contaId={id}
          descricao={String(watchedValues.descricao ?? '')}
          valorLiquido={valorLiquido}
          quantidadeParcelas={Number(watchedValues.quantidadeParcelas) || 1}
          dataVencimento={String(watchedValues.dataVencimento ?? '')}
          pessoaOptions={pessoaOptions}
          formaPagamentoOptions={formaPagamentoOptions}
          onClose={() => setReembolsoModalOpen(false)}
          onSuccess={(result) => {
            setReembolsoModalOpen(false);
            setReembolsoResult(result);
          }}
        />
      )}
    </div>
  );
}
