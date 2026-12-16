import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useInvalidateFinanceiro } from '../../../shared/invalidate-financeiro';
import { Button } from '../../../components/ui/Button';
import { ComboBox } from '../../../components/forms/ComboBox';
import { DateInput } from '../../../components/forms/DateInput';
import { CurrencyInput } from '../../../shared/CurrencyInput';
import { formatCurrencyBRL, roundCurrency } from '../../../shared/currency';
import { InlineAlert } from '../../../components/ui/InlineAlert';
import { formatDateBR } from '../../../shared/date';
import { financeiroApi } from '../../../services/http/financeiro-api';
import { contasReceberModuleConfig } from '../module-config';
import type { RateioOption, SelectOption, FormaPagamentoOption } from '../module-config';
import type { CriarReembolsoResponse } from '../../../types/financeiro';
import { getApiErrorMessage } from '../../../services/http/api-error';

type PagadorEntry = { id: string; nome: string };

type ReembolsoModalProps = {
  open: boolean;
  contaId: string;
  descricao: string;
  valorLiquido: number;
  quantidadeParcelas: number;
  dataVencimento: string;
  pessoaOptions: SelectOption[];
  formaPagamentoOptions: FormaPagamentoOption[];
  /** Responsável da conta de origem (quem fez a compra): pagador padrão do reembolso. */
  pagadorPadraoId?: string | null;
  /** Número desta parcela no grupo (1 quando não é parcelada). */
  numeroParcela?: number;
  /** Vencimento da fatura do cartão que contém esta parcela: vencimento padrão do reembolso. */
  vencimentoFatura?: string | null;
  /** Conta é ocorrência de despesa recorrente: pergunta "toda a recorrência" (padrão) ou "só esta". */
  origemRecorrente?: boolean;
  onClose: () => void;
  onSuccess: (result: CriarReembolsoResponse) => void;
};

export function ReembolsoModal({
  open,
  contaId,
  descricao,
  valorLiquido,
  quantidadeParcelas,
  dataVencimento,
  pessoaOptions,
  formaPagamentoOptions,
  pagadorPadraoId,
  numeroParcela = 1,
  vencimentoFatura,
  origemRecorrente = false,
  onClose,
  onSuccess
}: ReembolsoModalProps) {
  const [valorTotal, setValorTotal] = useState<number | null>(null);
  const [parcelarIgual, setParcelarIgual] = useState(false);
  const [todaRecorrencia, setTodaRecorrencia] = useState(true);
  const [pagadores, setPagadores] = useState<PagadorEntry[]>([]);
  const [addPagadorId, setAddPagadorId] = useState('');
  const [recebedorId, setRecebedorId] = useState('');
  const [formaPagamentoId, setFormaPagamentoId] = useState('');
  const [dataVenc, setDataVenc] = useState('');
  const [descricaoReembolso, setDescricaoReembolso] = useState('');
  const [contaGerencialId, setContaGerencialId] = useState('');
  const [observacao, setObservacao] = useState('');
  const [rateioOptions, setRateioOptions] = useState<RateioOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valorInputRef = useRef<HTMLInputElement>(null);

  // Reset form when modal opens
  useEffect(() => {
    if (!open) return;
    setValorTotal(valorLiquido);
    setParcelarIgual(false);
    setTodaRecorrencia(true);
    const padrao = pagadorPadraoId ? pessoaOptions.find((p) => p.value === pagadorPadraoId) : undefined;
    setPagadores(padrao ? [{ id: padrao.value, nome: String(padrao.label) }] : []);
    setAddPagadorId('');
    // O recebedor é escolhido pelo usuário a cada reembolso: não há padrão.
    setRecebedorId('');
    setFormaPagamentoId('');
    setDataVenc(vencimentoFatura || dataVencimento);
    setDescricaoReembolso(`Reembolso: ${descricao}`);
    setContaGerencialId('');
    setObservacao('');
    setError(null);
    setTimeout(() => valorInputRef.current?.select(), 50);
    let isCancelled = false;
    contasReceberModuleConfig
      .loadRateioOptions()
      .then((options) => { if (!isCancelled) setRateioOptions(options); })
      .catch(() => { if (!isCancelled) setError('Não foi possível carregar as contas gerenciais. Feche e abra de novo para tentar outra vez.'); });
    return () => { isCancelled = true; };
  }, [open, valorLiquido, descricao, dataVencimento, pagadorPadraoId, vencimentoFatura]); // eslint-disable-line react-hooks/exhaustive-deps

  const invalidateFinanceiro = useInvalidateFinanceiro();

  if (!open) return null;

  const pessoasDisponiveis = pessoaOptions.filter(
    (p) => !pagadores.some((pg) => pg.id === p.value)
  );

  // Escolher uma pessoa no select já a inclui como pagador: não depende de clicar em "+".
  function addPagador(pessoaId: string) {
    setAddPagadorId('');
    if (!pessoaId) return;
    const opt = pessoaOptions.find((p) => p.value === pessoaId);
    if (!opt) return;
    setPagadores((prev) => (prev.some((p) => p.id === opt.value) ? prev : [...prev, { id: opt.value, nome: String(opt.label) }]));
  }

  // Com "parcelar igual à origem", o valor digitado é o de cada parcela; o reembolso cobre esta
  // parcela e as seguintes do grupo.
  const parcelasReembolso = Math.max(1, quantidadeParcelas - Math.max(1, numeroParcela) + 1);
  const porParcela = parcelarIgual && quantidadeParcelas > 1;
  const totalReembolso = porParcela ? roundCurrency((valorTotal ?? 0) * parcelasReembolso) : (valorTotal ?? 0);
  const recebedorEhPagador = Boolean(recebedorId) && pagadores.some((p) => p.id === recebedorId);
  const recebedorNome = recebedorEhPagador ? pagadores.find((p) => p.id === recebedorId)?.nome : undefined;

  function removePagador(id: string) {
    setPagadores((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // O modal é aberto de dentro do <form> da conta e eventos do React atravessam portais:
    // sem isto, "Gerar Reembolso" também salvava a conta em edição (R2-FE-40).
    e.stopPropagation();
    setError(null);

    const valor = valorTotal ?? NaN;
    if (Number.isNaN(valor) || valor <= 0) { setError('Informe um valor válido.'); return; }
    if (pagadores.length === 0) { setError('Selecione ao menos um pagador.'); return; }
    if (!recebedorId) { setError('Selecione o recebedor do reembolso.'); return; }
    if (recebedorEhPagador) { setError(`${recebedorNome} não pode ser pagador e recebedor do mesmo reembolso.`); return; }
    if (!formaPagamentoId) { setError('Selecione a forma de pagamento.'); return; }
    if (!dataVenc) { setError('Informe a data de vencimento.'); return; }
    if (!contaGerencialId) { setError('Selecione a conta gerencial de receita.'); return; }

    setSubmitting(true);
    try {
      const result = await financeiroApi.reembolsos.criar({
        contaOrigemId: contaId,
        parcelarIgual,
        valorTotal: porParcela ? totalReembolso : valor,
        pagadoresIds: pagadores.map((p) => p.id),
        formaPagamentoId,
        dataVencimento: dataVenc,
        descricao: descricaoReembolso,
        observacao: observacao.trim() || null,
        rateios: [{ contaGerencialId, valor: porParcela ? totalReembolso : valor }],
        recebedorId,
        ...(origemRecorrente && quantidadeParcelas <= 1 ? { aplicarNaRecorrencia: todaRecorrencia } : {})
      });
      // O reembolso cria contas a receber e muda saldo previsto, agenda e pendências (R2-FE-02).
      invalidateFinanceiro();
      onSuccess(result);
    } catch (err) {
      setError(getApiErrorMessage(err) ?? 'Erro ao gerar reembolso.');
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Gerar reembolso"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-on-surface/10 bg-surface-container-low shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-on-surface/8 bg-surface-container-low px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
              <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>receipt_long</span>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Reembolso</p>
              <h2 className="font-headline text-base font-bold text-on-surface leading-tight">Gerar Reembolso</h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            className="grid h-8 w-8 place-items-center rounded-xl text-on-surface-variant transition-colors hover:bg-on-surface/8"
            onClick={onClose}
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Origin banner */}
        <div className="mx-5 mt-4 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-0.5">Conta de origem</p>
          <p className="text-sm font-semibold text-on-surface leading-snug">{descricao}</p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {quantidadeParcelas > 1
              ? `${formatCurrencyBRL(valorLiquido)} por parcela · parcela ${numeroParcela} de ${quantidadeParcelas}`
              : formatCurrencyBRL(valorLiquido)}
            {' · '}
            {vencimentoFatura ? `fatura vence ${formatDateBR(vencimentoFatura)}` : `venc. ${formatDateBR(dataVencimento)}`}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="px-5 pb-5 pt-4 space-y-4">

          {/* Valor total */}
          <div className="space-y-1.5">
            <label htmlFor="reembolso-valor" className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
              {porParcela ? 'Valor por parcela' : 'Valor do reembolso'}
            </label>
            <CurrencyInput
              id="reembolso-valor"
              ref={valorInputRef}
              value={valorTotal}
              onChange={setValorTotal}
              className="w-full rounded-xl border border-on-surface/12 bg-surface-container px-3 py-2.5 text-sm font-mono text-on-surface outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30"
              placeholder="0,00"
            />
            {porParcela ? (
              <p className="text-xs text-on-surface-variant">
                {parcelasReembolso} reembolso{parcelasReembolso !== 1 ? 's' : ''} de {formatCurrencyBRL(valorTotal ?? 0)} · total {formatCurrencyBRL(totalReembolso)}
              </p>
            ) : null}
          </div>

          {/* Parcelar igual — only when original has multiple parcelas */}
          {quantidadeParcelas > 1 && (
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-on-surface/8 bg-surface-container px-4 py-3">
              <input
                type="checkbox"
                checked={parcelarIgual}
                onChange={(e) => setParcelarIgual(e.target.checked)}
                className="accent-primary h-4 w-4"
              />
              <div>
                <p className="text-sm font-semibold text-on-surface">Parcelar igual à origem</p>
                <p className="text-xs text-on-surface-variant">
                  Gera um reembolso para esta parcela e cada uma das seguintes ({parcelasReembolso} no total), com o
                  valor por parcela e o vencimento da fatura de cada uma. As de meses seguintes nascem como Futuro e
                  viram Pendente quando o mês chega.
                </p>
              </div>
            </label>
          )}

          {origemRecorrente && quantidadeParcelas <= 1 && (
            <fieldset className="space-y-2 rounded-2xl border border-on-surface/8 bg-surface-container px-4 py-3">
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-on-surface-variant">Despesa recorrente</legend>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="radio" name="reembolso-escopo" className="mt-1 accent-primary" checked={todaRecorrencia} onChange={() => setTodaRecorrencia(true)} />
                <span>
                  <span className="block text-sm font-semibold text-on-surface">Toda a recorrência</span>
                  <span className="block text-xs text-on-surface-variant">
                    Cada ocorrência (já gerada ou futura) ganha o seu reembolso, no mesmo dia do mês. As do mês atual ficam Pendente; as seguintes, Futuro.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="radio" name="reembolso-escopo" className="mt-1 accent-primary" checked={!todaRecorrencia} onChange={() => setTodaRecorrencia(false)} />
                <span className="block text-sm font-semibold text-on-surface">Só esta ocorrência</span>
              </label>
            </fieldset>
          )}

          {/* Pagadores */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
              Pagadores <span className="text-on-surface-variant/60 normal-case font-normal">(quem vai reembolsar)</span>
            </label>

            {pagadores.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pagadores.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
                  >
                    {p.nome}
                    <button
                      type="button"
                      aria-label={`Remover ${p.nome}`}
                      onClick={() => removePagador(p.id)}
                      className="text-primary/60 hover:text-primary"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">close</span>
                    </button>
                  </span>
                ))}
              </div>
            )}

            <ComboBox
              aria-label="Adicionar pagador"
              value={addPagadorId}
              options={pessoasDisponiveis.map((p) => ({ label: String(p.label), value: p.value }))}
              placeholder={pagadores.length === 0 ? 'Selecionar pagador...' : 'Adicionar outro pagador...'}
              onChange={addPagador}
            />
            {pagadores.length > 1 && (
              <p className="text-xs text-on-surface-variant">
                Valor dividido igualmente: {formatCurrencyBRL((valorTotal ?? 0) / pagadores.length)} por pagador
              </p>
            )}
          </div>

          {/* Recebedor (membro que recebe) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
              Recebedor <span className="text-on-surface-variant/60 normal-case font-normal">(quem recebe o reembolso)</span>
            </label>
            <ComboBox
              aria-label="Recebedor"
              value={recebedorId}
              options={pessoaOptions.map((p) => ({ label: String(p.label), value: p.value }))}
              placeholder="Selecionar recebedor..."
              onChange={setRecebedorId}
            />
            {recebedorEhPagador ? (
              <p className="text-xs font-semibold text-error">{recebedorNome} já é pagador: escolha outra pessoa para receber.</p>
            ) : null}
          </div>

          {/* Forma de pagamento */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Forma de Pagamento</label>
            <ComboBox
              aria-label="Forma de pagamento"
              value={formaPagamentoId}
              options={formaPagamentoOptions.map((f) => ({ label: f.label, value: f.value }))}
              placeholder="Selecionar..."
              onChange={setFormaPagamentoId}
            />
          </div>

          {/* Data de vencimento */}
          <div className="space-y-1.5">
            <label htmlFor="reembolso-vencimento" className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Data de Vencimento</label>
            {porParcela ? (
              <p className="text-xs text-on-surface-variant">
                Cada reembolso vence junto com {vencimentoFatura ? 'a fatura' : 'o vencimento'} da sua parcela de origem
                {vencimentoFatura ? ` (esta: ${formatDateBR(vencimentoFatura)})` : ''}.
              </p>
            ) : (
              <DateInput id="reembolso-vencimento" aria-label="Data de Vencimento" value={dataVenc} onChange={setDataVenc} compact />
            )}
          </div>

          {/* Descrição */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Descrição</label>
            <input
              type="text"
              value={descricaoReembolso}
              onChange={(e) => setDescricaoReembolso(e.target.value)}
              maxLength={200}
              className="w-full rounded-xl border border-on-surface/12 bg-surface-container px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30"
            />
          </div>

          {/* Conta gerencial */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Conta Gerencial (Receita)</label>
            <ComboBox
              aria-label="Conta gerencial"
              value={contaGerencialId}
              options={rateioOptions}
              placeholder="Selecionar..."
              onChange={setContaGerencialId}
            />
          </div>

          {/* Observação */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
              Observação <span className="text-on-surface-variant/60 normal-case font-normal">(opcional)</span>
            </label>
            <textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              rows={2}
              maxLength={500}
              className="w-full resize-none rounded-xl border border-on-surface/12 bg-surface-container px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30"
            />
          </div>

          {error && (
            <InlineAlert icon="error" tone="error" role="alert">{error}</InlineAlert>
          )}

          <div className="flex gap-3 pt-1">
            <Button type="button" variant="secondary" className="flex-1 rounded-2xl" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" className="flex-1 rounded-2xl" loading={submitting} disabled={submitting}>
              Gerar Reembolso
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
