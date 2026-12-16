import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ChoiceDialog } from '../../../components/feedback/ChoiceDialog';
import { ComboBox } from '../../../components/forms/ComboBox';
import { CurrencyInput } from '../../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import { financeiroApi } from '../../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../../services/http/api-error';
import { notify } from '../../../store/notification-store';
import type { FormaPagamentoOption, SelectOption } from '../module-config';
import type {
  EscopoPropagacaoReembolso,
  GrupoReembolsoInfo,
  PropagacaoReembolsoResponse,
  PropagarReembolsoRecorrentePayload
} from '../../../types/financeiro';

type Props = {
  grupoReembolso: GrupoReembolsoInfo;
  /** Conta aberta na tela: na conta a receber do reembolso, a edição parte dela. */
  contaId?: string;
  isPagar: boolean;
  /** Status da conta aberta (liquidada não é editável). */
  statusCodigo?: string;
  valorAtual: number;
  pagadorAtualId?: string | null;
  recebedorAtualId?: string | null;
  formaPagamentoAtualId?: string | null;
  pessoaOptions: SelectOption[];
  formaPagamentoOptions: FormaPagamentoOption[];
  onAlterado: () => void | Promise<void>;
};

/**
 * Reembolso ligado à recorrência da despesa: mostra o modelo, oferece "Aplicar a toda a recorrência"
 * (reembolso avulso de ocorrência recorrente) e, na conta a receber do reembolso, edita valor, pessoas,
 * forma e dia escolhendo o escopo ("só esta ocorrência" ou "esta e as futuras em aberto") com a prévia
 * do backend — o mesmo resumo que o MCP mostra.
 */
export function ReembolsoRecorrenteCard({
  grupoReembolso,
  contaId,
  isPagar,
  statusCodigo,
  valorAtual,
  pagadorAtualId,
  recebedorAtualId,
  formaPagamentoAtualId,
  pessoaOptions,
  formaPagamentoOptions,
  onAlterado
}: Props) {
  const modelo = grupoReembolso.recorrente ?? null;
  const grupoId = grupoReembolso.grupoReembolsoId;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aplicarOpen, setAplicarOpen] = useState(false);
  const [escopoOpen, setEscopoOpen] = useState(false);
  const [previa, setPrevia] = useState<{ escopo: EscopoPropagacaoReembolso; resposta: PropagacaoReembolsoResponse } | null>(null);

  const [valor, setValor] = useState<number | null>(valorAtual);
  const [dia, setDia] = useState<string>(modelo ? String(modelo.diaVencimento) : '');
  const [pagadorId, setPagadorId] = useState(pagadorAtualId ?? '');
  const [recebedorId, setRecebedorId] = useState(recebedorAtualId ?? '');
  const [formaId, setFormaId] = useState(formaPagamentoAtualId ?? '');

  useEffect(() => {
    setValor(valorAtual);
    setDia(modelo ? String(modelo.diaVencimento) : '');
    setPagadorId(pagadorAtualId ?? '');
    setRecebedorId(recebedorAtualId ?? '');
    setFormaId(formaPagamentoAtualId ?? '');
  }, [valorAtual, modelo, pagadorAtualId, recebedorAtualId, formaPagamentoAtualId]);

  const todoCancelado = grupoReembolso.contas.length > 0 && grupoReembolso.contas.every((c) => c.statusCodigo === 'CANCELADA');
  const podeAplicarNaRecorrencia = !modelo && Boolean(grupoReembolso.regraRecorrenciaOrigemId) && !todoCancelado;
  const editavel = Boolean(modelo) && !isPagar && Boolean(contaId) &&
    statusCodigo !== 'LIQUIDADA' && statusCodigo !== 'PARCIAL' && statusCodigo !== 'CANCELADA';

  if (!modelo && !podeAplicarNaRecorrencia) return null;

  function montarPayload(escopo: EscopoPropagacaoReembolso): PropagarReembolsoRecorrentePayload {
    const diaNumero = Number(dia);
    return {
      contaReceberId: contaId!,
      escopo,
      valor: valor !== null && valor !== valorAtual ? valor : null,
      pagadorId: pagadorId && pagadorId !== pagadorAtualId ? pagadorId : null,
      recebedorId: recebedorId && recebedorId !== recebedorAtualId ? recebedorId : null,
      formaPagamentoId: formaId && formaId !== formaPagamentoAtualId ? formaId : null,
      diaVencimento: dia && modelo && diaNumero !== modelo.diaVencimento ? diaNumero : null
    };
  }

  const alterou = editavel && (() => {
    const p = montarPayload('SoEsta');
    return p.valor !== null || p.pagadorId !== null || p.recebedorId !== null || p.formaPagamentoId !== null || p.diaVencimento !== null;
  })();

  async function aplicarNaRecorrencia() {
    setBusy(true);
    setError(null);
    try {
      const r = await financeiroApi.reembolsos.aplicarNaRecorrencia(grupoId);
      setAplicarOpen(false);
      notify('success', 'Reembolso aplicado à recorrência',
        r.contasReceber.length > 0
          ? `${r.contasReceber.length} reembolso(s) gerado(s) nas ocorrências seguintes.`
          : 'Nenhum reembolso faltando.');
      await onAlterado();
    } catch (err) {
      setError(getApiErrorMessage(err) ?? 'Não foi possível aplicar o reembolso à recorrência.');
    } finally {
      setBusy(false);
    }
  }

  async function carregarPrevia(escopo: EscopoPropagacaoReembolso) {
    const diaNumero = Number(dia);
    if (dia && (!Number.isInteger(diaNumero) || diaNumero < 1 || diaNumero > 31)) {
      setError('Dia de vencimento deve estar entre 1 e 31.');
      return;
    }
    if (valor !== null && valor <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const resposta = await financeiroApi.reembolsos.previaPropagacao(grupoId, montarPayload(escopo));
      setEscopoOpen(false);
      setPrevia({ escopo, resposta });
    } catch (err) {
      setError(getApiErrorMessage(err) ?? 'Não foi possível calcular a prévia.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmarPropagacao() {
    if (!previa) return;
    setBusy(true);
    setError(null);
    try {
      const r = await financeiroApi.reembolsos.propagar(grupoId, montarPayload(previa.escopo));
      setPrevia(null);
      notify('success', 'Reembolso atualizado', r.resumo);
      await onAlterado();
    } catch (err) {
      setError(getApiErrorMessage(err) ?? 'Não foi possível atualizar o reembolso.');
    } finally {
      setBusy(false);
    }
  }

  const umPagador = (modelo?.pagadoresIds.length ?? 0) <= 1;
  const opcoesPessoa = pessoaOptions.map((p) => ({ label: String(p.label), value: p.value }));

  return (
    <div className="space-y-2.5 rounded-xl border border-secondary/20 bg-surface-container px-3 py-2.5" data-testid="reembolso-recorrente">
      {modelo ? (
        <div className="flex items-start gap-1.5">
          <span className="material-symbols-outlined text-base text-secondary" aria-hidden>autorenew</span>
          <p className="text-xs text-on-surface">
            <span className="font-bold">Reembolso recorrente</span>: {formatCurrencyBRL(modelo.valorTotal)} todo mês, dia {modelo.diaVencimento}
            {modelo.recebedorNome ? ` · recebe ${modelo.recebedorNome}` : ''}
            {modelo.pagadoresNomes.length ? ` · paga ${modelo.pagadoresNomes.join(', ')}` : ''}. As próximas ocorrências da despesa ganham o reembolso automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-on-surface-variant">
            A despesa é recorrente e este reembolso vale só para esta ocorrência.
          </p>
          <Button type="button" variant="secondary" className="w-full" disabled={busy} onClick={() => setAplicarOpen(true)}>
            Aplicar a toda a recorrência
          </Button>
        </div>
      )}

      {editavel ? (
        <div className="space-y-2 border-t border-on-surface/8 pt-2.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Editar reembolso recorrente</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-on-surface-variant">
              <span>Valor</span>
              <CurrencyInput
                aria-label="Valor do reembolso"
                value={valor}
                onChange={setValor}
                className="w-full rounded-xl border border-on-surface/12 bg-surface-container-low px-2 py-1.5 text-sm font-mono text-on-surface"
              />
            </label>
            <label className="space-y-1 text-xs text-on-surface-variant">
              <span>Dia do vencimento</span>
              <input
                aria-label="Dia do vencimento"
                type="number"
                min={1}
                max={31}
                value={dia}
                onChange={(e) => setDia(e.target.value)}
                className="w-full rounded-xl border border-on-surface/12 bg-surface-container-low px-2 py-1.5 text-sm text-on-surface"
              />
            </label>
          </div>
          {umPagador ? (
            <ComboBox aria-label="Pagador do reembolso" value={pagadorId} options={opcoesPessoa} placeholder="Pagador" onChange={setPagadorId} />
          ) : null}
          <ComboBox aria-label="Recebedor do reembolso" value={recebedorId} options={opcoesPessoa} placeholder="Recebedor" onChange={setRecebedorId} />
          <ComboBox
            aria-label="Forma de pagamento do reembolso"
            value={formaId}
            options={formaPagamentoOptions.map((f) => ({ label: f.label, value: f.value }))}
            placeholder="Forma de pagamento"
            onChange={setFormaId}
          />
          <Button type="button" variant="secondary" className="w-full" disabled={!alterou || busy} onClick={() => setEscopoOpen(true)}>
            Aplicar alterações
          </Button>
        </div>
      ) : null}

      {error ? <p className="text-xs font-bold text-error" role="alert">{error}</p> : null}

      <ChoiceDialog
        open={aplicarOpen}
        title="Aplicar a toda a recorrência"
        icon="autorenew"
        description="O reembolso passa a acompanhar a recorrência da despesa: cada ocorrência seguinte (já gerada ou futura) ganha um reembolso com o mesmo pagador, recebedor, forma, valor, categoria e dia de vencimento. Ocorrências que já têm reembolso não são duplicadas."
        busy={busy}
        onClose={() => setAplicarOpen(false)}
        actions={[{ label: 'Aplicar', onClick: () => void aplicarNaRecorrencia(), loading: busy, disabled: busy }]}
      />

      <ChoiceDialog
        open={escopoOpen}
        title="Aplicar alterações do reembolso"
        icon="autorenew"
        description="Este reembolso faz parte de uma recorrência. Onde aplicar as alterações? Reembolsos já liquidados nunca mudam."
        busy={busy}
        onClose={() => setEscopoOpen(false)}
        actions={[
          { label: 'Só esta ocorrência', variant: 'secondary', onClick: () => void carregarPrevia('SoEsta'), disabled: busy },
          { label: 'Esta e as futuras em aberto', onClick: () => void carregarPrevia('EstaEFuturas'), disabled: busy }
        ]}
      />

      <ChoiceDialog
        open={previa !== null}
        title="Confirmar alteração"
        icon="fact_check"
        description={previa?.resposta.resumo}
        busy={busy}
        size="lg"
        onClose={() => setPrevia(null)}
        actions={[{ label: 'Confirmar', onClick: () => void confirmarPropagacao(), loading: busy, disabled: busy || !previa?.resposta.totalAlteradas }]}
      >
        {previa ? (
          <ul className="max-h-60 space-y-1 overflow-y-auto text-xs" aria-label="Reembolsos que mudam">
            {previa.resposta.itens.map((i) => (
              <li key={i.contaReceberId} className="flex justify-between gap-2 rounded-lg bg-surface-container px-2 py-1">
                <span>
                  {formatDateBR(i.vencimentoAtual)} → {formatDateBR(i.vencimentoNovo)}
                  {i.editadaIndividualmente ? <span className="ml-1 font-bold text-warning">editada individualmente, será sobrescrita</span> : null}
                </span>
                <span className="font-mono">{formatCurrencyBRL(i.valorAtual)} → {formatCurrencyBRL(i.valorNovo)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </ChoiceDialog>
    </div>
  );
}
