import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { formFieldClass, formLabelClass } from '../../components/forms/FormPrimitives';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { loadAllPages } from '../../shared/load-all-pages';
import { invalidateFinanceiro } from '../../shared/invalidate-financeiro';
import { useModalLayer } from '../../shared/modal-stack';
import { notify } from '../../store/notification-store';
import type { MovimentacaoDetalhe } from '../../types/financeiro';

type Props = {
  movimentacao: MovimentacaoDetalhe;
  onClose: () => void;
};

/**
 * Edição de transferência entre contas (bottom sheet no mobile, diálogo no desktop).
 * A movimentação aberta é uma das pernas: Saída = conta de origem, Entrada = conta de destino.
 * A outra conta vem da transferência (`transferenciaId`).
 */
export function EditarTransferenciaModal({ movimentacao, onClose }: Props) {
  const queryClient = useQueryClient();
  const isTopModal = useModalLayer(true);

  const transferenciaQuery = useQuery({
    queryKey: ['transferencias', 'detalhe', movimentacao.transferenciaId],
    queryFn: () => financeiroApi.transferencias.obterPorId(movimentacao.transferenciaId!),
    enabled: !!movimentacao.transferenciaId
  });

  const contasQuery = useQuery({
    queryKey: ['contas-bancarias', 'editar-transferencia'],
    queryFn: () => loadAllPages((page) => cadastrosApi.contasBancarias.listar({ page, pageSize: 100, ativo: true })),
    staleTime: 5 * 60_000
  });

  const isSaida = movimentacao.tipo === 'Saida';
  const [data, setData] = useState(movimentacao.dataMovimentacao);
  const [valor, setValor] = useState<number>(movimentacao.valor);
  const [origemId, setOrigemId] = useState<string | undefined>(isSaida ? movimentacao.contaBancariaId ?? undefined : undefined);
  const [destinoId, setDestinoId] = useState<string | undefined>(isSaida ? undefined : movimentacao.contaBancariaId ?? undefined);
  const [observacao, setObservacao] = useState(movimentacao.observacao ?? '');
  const [saving, setSaving] = useState(false);

  const transferencia = transferenciaQuery.data;
  useEffect(() => {
    if (!transferencia) return;
    setOrigemId((atual) => atual ?? transferencia.contaBancariaOrigemId);
    setDestinoId((atual) => atual ?? transferencia.contaBancariaDestinoId);
  }, [transferencia]);

  const contas = useMemo(() => {
    const opcoes = (contasQuery.data?.items ?? []).map((c) => ({ label: c.nome, value: c.id }));
    const garantir = (id: string | undefined, nome: string | null | undefined) => {
      if (id && nome && !opcoes.some((o) => o.value === id)) opcoes.push({ label: nome, value: id });
    };
    garantir(transferencia?.contaBancariaOrigemId, transferencia?.origemNome);
    garantir(transferencia?.contaBancariaDestinoId, transferencia?.destinoNome);
    garantir(movimentacao.contaBancariaId ?? undefined, movimentacao.contaBancariaNome);
    return opcoes;
  }, [contasQuery.data, transferencia, movimentacao.contaBancariaId, movimentacao.contaBancariaNome]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && isTopModal()) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving, isTopModal]);

  const invalido = !data || !(valor > 0) || !origemId || !destinoId || origemId === destinoId;

  async function salvar() {
    if (invalido || saving) return;
    setSaving(true);
    try {
      await financeiroApi.movimentacoes.editarTransferencia(movimentacao.id, {
        data,
        valor,
        contaBancariaOrigemId: origemId,
        contaBancariaDestinoId: destinoId,
        observacao: observacao.trim() ? observacao.trim() : null
      });
      invalidateFinanceiro(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['transferencias'] });
      void queryClient.invalidateQueries({ queryKey: ['contas-bancarias'] });
      notify('success', 'Transferência atualizada');
      onClose();
    } catch (error) {
      notify('error', 'Não foi possível editar a transferência', getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="editar-transferencia-titulo"
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-on-surface/10 bg-surface-container-low p-5 sm:p-7 shadow-2xl max-h-[92dvh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="mb-5 flex items-start gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>swap_horiz</span>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Transferência entre contas</p>
            <h3 id="editar-transferencia-titulo" className="font-headline text-lg font-bold text-on-surface leading-tight">
              Editar transferência
            </h3>
          </div>
        </div>

        <form
          className="grid grid-cols-2 gap-x-3 gap-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void salvar();
          }}
        >
          <div className="col-span-2 space-y-2">
            <label className={formLabelClass}>Conta origem</label>
            <ComboBox
              aria-label="Conta origem"
              value={origemId}
              onChange={setOrigemId}
              options={contas.filter((c) => c.value !== destinoId)}
              placeholder="Selecionar conta..."
            />
          </div>
          <div className="col-span-2 space-y-2">
            <label className={formLabelClass}>Conta destino</label>
            <ComboBox
              aria-label="Conta destino"
              value={destinoId}
              onChange={setDestinoId}
              options={contas.filter((c) => c.value !== origemId)}
              placeholder="Selecionar conta..."
            />
          </div>
          <div className="space-y-2">
            <label className={formLabelClass}>Valor</label>
            <CurrencyInput aria-label="Valor" value={valor} onChange={(v) => setValor(v ?? 0)} className={formFieldClass} />
          </div>
          <div className="space-y-2">
            <label className={formLabelClass}>Data</label>
            <DateInput ariaLabel="Data da transferência" value={data} onChange={(v) => setData(v ?? '')} />
          </div>
          <div className="col-span-2 space-y-2">
            <label htmlFor="editar-transferencia-observacao" className={formLabelClass}>Observação (opcional)</label>
            <input
              id="editar-transferencia-observacao"
              className={formFieldClass}
              value={observacao}
              onChange={(event) => setObservacao(event.target.value)}
              maxLength={500}
            />
          </div>
          {transferenciaQuery.isError ? (
            <p role="alert" className="col-span-2 text-xs font-semibold text-error">
              Não foi possível carregar a outra conta da transferência.
            </p>
          ) : null}
          <div className="col-span-2 mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button type="submit" disabled={invalido || saving} loading={saving} className="w-full sm:w-auto">
              Salvar alterações
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
