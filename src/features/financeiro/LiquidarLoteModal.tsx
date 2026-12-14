import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { formatCurrencyBRL, toCentavos } from '../../shared/currency';
import { formatDateBR, todayIso } from '../../shared/date';
import { pluralize } from '../../shared/format';
import { useModalLayer } from '../../shared/modal-stack';
import type { SelectOption } from './module-config';

export type LiquidarLoteItem = {
  id: string;
  descricao: string;
  pessoa?: string | null;
  dataVencimento?: string | null;
  /** Saldo em aberto: é o valor que o servidor liquida para esta conta. */
  saldo: number;
  /** Motivo da falha na última tentativa, quando houve. */
  erro?: string;
};

export type LiquidarLoteValues = {
  dataLiquidacao: string;
  contaBancariaId: string;
  /** Vazio: cada conta mantém a forma de pagamento que já tem. */
  formaPagamentoId: string;
};

type Props = {
  open: boolean;
  tipo: 'pagar' | 'receber';
  itens: LiquidarLoteItem[];
  contaBancariaOptions: SelectOption[];
  formaPagamentoOptions: SelectOption[];
  defaultContaBancariaId?: string;
  defaultFormaPagamentoId?: string;
  loading: boolean;
  /** Erro da requisição inteira (400, 403, rede). */
  error?: string;
  /** Resumo da última tentativa, quando alguma conta falhou. */
  resultado?: { liquidadas: number; falhas: number } | null;
  onClose: () => void;
  onConfirmar: (values: LiquidarLoteValues) => void;
};

const fieldLabel = 'text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-1 block';

/**
 * Liquidação em lote (S3): uma data e uma conta bancária para todas as contas selecionadas. Cada
 * conta é liquidada pelo saldo em aberto, em transação própria: a falha de uma não desfaz as outras,
 * e as que falharem continuam aqui, com o motivo, para nova tentativa.
 */
export function LiquidarLoteModal({
  open,
  tipo,
  itens,
  contaBancariaOptions,
  formaPagamentoOptions,
  defaultContaBancariaId = '',
  defaultFormaPagamentoId = '',
  loading,
  error,
  resultado,
  onClose,
  onConfirmar
}: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const isTopModal = useModalLayer(open);
  const [data, setData] = useState(todayIso());
  const [dataFuturaRecusada, setDataFuturaRecusada] = useState(false);
  const [contaBancariaId, setContaBancariaId] = useState(defaultContaBancariaId);
  const [formaPagamentoId, setFormaPagamentoId] = useState(defaultFormaPagamentoId);
  const [faltaConta, setFaltaConta] = useState(false);
  const onCloseRef = useRef(onClose);
  const loadingRef = useRef(loading);
  useEffect(() => {
    onCloseRef.current = onClose;
    loadingRef.current = loading;
  });

  // Reabre sempre com hoje e com as últimas escolhas (ajuste de estado durante o render).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setData(todayIso());
      setDataFuturaRecusada(false);
      setContaBancariaId(defaultContaBancariaId);
      setFormaPagamentoId(defaultFormaPagamentoId);
      setFaltaConta(false);
    }
  }

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (!isTopModal()) return;
      if (event.key === 'Escape' && !loadingRef.current) onCloseRef.current();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, isTopModal]);

  if (!open) return null;

  const total = itens.reduce((soma, item) => soma + toCentavos(item.saldo), 0) / 100;
  const verbo = tipo === 'pagar' ? 'pagamento' : 'recebimento';
  const falhas = itens.filter((item) => item.erro);

  function confirmar() {
    if (!contaBancariaId) {
      setFaltaConta(true);
      return;
    }
    onConfirmar({ dataLiquidacao: data, contaBancariaId, formaPagamentoId });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (!loading && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-on-surface/10 bg-surface-container-low shadow-2xl outline-none sm:max-w-lg sm:rounded-3xl"
      >
        <div className="flex items-start gap-3 px-5 pt-5 sm:px-7 sm:pt-7">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <span aria-hidden="true" className="material-symbols-outlined text-2xl">checklist</span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Liquidar em lote</p>
            <h3 id={titleId} className="font-headline text-lg font-bold leading-tight text-on-surface">
              {pluralize(itens.length, 'conta selecionada', 'contas selecionadas')}
            </h3>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-7">
          {resultado ? (
            <div role="alert" className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-on-surface">
              <p className="font-semibold">
                {pluralize(resultado.liquidadas, 'conta foi liquidada', 'contas foram liquidadas')}; {pluralize(resultado.falhas, 'não foi', 'não foram')}.
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                As que falharam continuam selecionadas, com o motivo abaixo. Corrija e tente de novo, ou feche para tratá-las uma a uma.
              </p>
            </div>
          ) : null}
          {error ? <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm font-semibold text-error">{error}</p> : null}

          <div className="rounded-2xl border border-on-surface/10 bg-surface-container">
            <ul aria-label="Contas selecionadas" className="max-h-52 divide-y divide-on-surface/5 overflow-y-auto">
              {itens.map((item) => (
                <li key={item.id} className="px-4 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-on-surface">{item.descricao}</div>
                      <div className="truncate text-xs text-on-surface-variant">
                        {[item.pessoa, item.dataVencimento ? `vence ${formatDateBR(item.dataVencimento)}` : null].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-on-surface">{formatCurrencyBRL(item.saldo)}</span>
                  </div>
                  {item.erro ? (
                    <div className="mt-1 flex items-start gap-1 text-xs font-semibold text-error">
                      <span aria-hidden="true" className="material-symbols-outlined text-sm">error</span>
                      {item.erro}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-3 border-t border-on-surface/10 px-4 py-3">
              <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Total a liquidar</span>
              <strong data-testid="lote-total" className="text-lg font-black text-on-surface">{formatCurrencyBRL(total)}</strong>
            </div>
          </div>
          <p className="text-xs text-on-surface-variant">
            Cada conta é liquidada pelo saldo em aberto. Para {verbo} parcial, com juros ou em mais de uma conta bancária, liquide a conta sozinha.
          </p>

          <div>
            <span className={fieldLabel}>Data do {verbo}</span>
            <DateInput
              mode="date"
              value={data}
              max={todayIso()}
              ariaLabel={`Data do ${verbo}`}
              onOutOfRange={() => setDataFuturaRecusada(true)}
              onChange={(value) => {
                if (!value) return;
                if (value > todayIso()) {
                  setDataFuturaRecusada(true);
                  return;
                }
                setDataFuturaRecusada(false);
                setData(value);
              }}
            />
            {dataFuturaRecusada ? (
              <p role="alert" className="mt-1 text-xs font-semibold text-error">A data do {verbo} não pode ser futura.</p>
            ) : null}
          </div>

          <div>
            <span className={fieldLabel}>Conta bancária</span>
            <ComboBox
              aria-label="Conta bancária"
              value={contaBancariaId}
              placeholder="Selecionar conta..."
              options={contaBancariaOptions.map((option) => ({ value: option.value, label: option.label }))}
              onChange={(value) => { setContaBancariaId(value); setFaltaConta(false); }}
            />
            {faltaConta ? <p role="alert" className="mt-1 text-xs font-semibold text-error">Escolha a conta bancária.</p> : null}
          </div>

          <div>
            <span className={fieldLabel}>Forma de pagamento</span>
            <ComboBox
              aria-label="Forma de pagamento"
              value={formaPagamentoId}
              options={[{ value: '', label: 'Manter a forma de cada conta' }, ...formaPagamentoOptions.map((option) => ({ value: option.value, label: option.label }))]}
              onChange={setFormaPagamentoId}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-on-surface/10 px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
          <Button type="button" variant="secondary" size="lg" disabled={loading} onClick={onClose}>
            {resultado ? 'Fechar' : 'Cancelar'}
          </Button>
          <Button type="button" size="lg" loading={loading} onClick={confirmar}>
            {falhas.length > 0
              ? `Tentar de novo (${itens.length})`
              : `Liquidar ${pluralize(itens.length, 'conta', 'contas')} · ${formatCurrencyBRL(total)}`}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
