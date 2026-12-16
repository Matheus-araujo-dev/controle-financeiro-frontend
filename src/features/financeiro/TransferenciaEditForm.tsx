import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SaveOutlined } from '@ant-design/icons';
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
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { notify } from '../../store/notification-store';
import type { MovimentacaoDetalhe } from '../../types/financeiro';

type Props = {
  movimentacao: MovimentacaoDetalhe;
};

type Valores = {
  data: string;
  valor: number;
  origemId: string | undefined;
  destinoId: string | undefined;
  observacao: string;
};

function valoresIniciais(mov: MovimentacaoDetalhe): Valores {
  const isSaida = mov.tipo === 'Saida';
  return {
    data: mov.dataMovimentacao,
    valor: mov.valor,
    origemId: mov.contaBancariaOrigemId ?? (isSaida ? mov.contaBancariaId ?? undefined : undefined),
    destinoId: mov.contaBancariaDestinoId ?? (isSaida ? undefined : mov.contaBancariaId ?? undefined),
    observacao: mov.observacao ?? ''
  };
}

/**
 * Formulário da transferência direto na tela de detalhe (padrão das telas de detalhe editáveis):
 * data, valor, conta de origem, conta de destino e observação, com "Salvar".
 */
export function TransferenciaEditForm({ movimentacao }: Props) {
  const queryClient = useQueryClient();
  const iniciais = useMemo(() => valoresIniciais(movimentacao), [movimentacao]);
  const [valores, setValores] = useState<Valores>(iniciais);
  const [saving, setSaving] = useState(false);

  // Detalhe recarregado (após salvar) vira a nova base do formulário.
  useEffect(() => setValores(iniciais), [iniciais]);

  const contasQuery = useQuery({
    queryKey: ['contas-bancarias', 'editar-transferencia'],
    queryFn: () => loadAllPages((page) => cadastrosApi.contasBancarias.listar({ page, pageSize: 100, ativo: true })),
    staleTime: 5 * 60_000
  });

  const contas = useMemo(() => {
    const opcoes = (contasQuery.data?.items ?? []).map((c) => ({ label: c.nome, value: c.id }));
    const garantir = (id: string | null | undefined, nome: string | null | undefined) => {
      if (id && nome && !opcoes.some((o) => o.value === id)) opcoes.push({ label: nome, value: id });
    };
    garantir(movimentacao.contaBancariaOrigemId, movimentacao.contaBancariaOrigemNome);
    garantir(movimentacao.contaBancariaDestinoId, movimentacao.contaBancariaDestinoNome);
    garantir(movimentacao.contaBancariaId, movimentacao.contaBancariaNome);
    return opcoes;
  }, [contasQuery.data, movimentacao]);

  const dirty =
    valores.data !== iniciais.data ||
    valores.valor !== iniciais.valor ||
    valores.origemId !== iniciais.origemId ||
    valores.destinoId !== iniciais.destinoId ||
    valores.observacao !== iniciais.observacao;
  const guard = useUnsavedChangesGuard(dirty);

  const erro = !valores.data
    ? 'Informe a data.'
    : !(valores.valor > 0)
      ? 'Informe um valor maior que zero.'
      : !valores.origemId || !valores.destinoId
        ? 'Selecione as contas de origem e destino.'
        : valores.origemId === valores.destinoId
          ? 'Origem e destino devem ser contas diferentes.'
          : null;

  const set = <K extends keyof Valores>(campo: K, valor: Valores[K]) => setValores((v) => ({ ...v, [campo]: valor }));

  async function salvar() {
    if (erro || saving || !dirty) return;
    setSaving(true);
    try {
      await financeiroApi.movimentacoes.editarTransferencia(movimentacao.id, {
        data: valores.data,
        valor: valores.valor,
        contaBancariaOrigemId: valores.origemId!,
        contaBancariaDestinoId: valores.destinoId!,
        observacao: valores.observacao.trim() ? valores.observacao.trim() : null
      });
      invalidateFinanceiro(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['movimentacoes'] });
      void queryClient.invalidateQueries({ queryKey: ['transferencias'] });
      void queryClient.invalidateQueries({ queryKey: ['contas-bancarias'] });
      notify('success', 'Transferência atualizada');
    } catch (error) {
      notify('error', 'Não foi possível editar a transferência', getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-lg">
      {guard.dialog}
      <div className="flex items-center gap-3 mb-5">
        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontVariationSettings: "'FILL' 1" }}>swap_horiz</span>
        <h3 className="font-headline font-bold text-on-surface uppercase tracking-tight">Transferência entre contas</h3>
      </div>
      <form
        aria-label="Editar transferência"
        className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4"
        {...guard.formProps}
        onSubmit={(event) => {
          event.preventDefault();
          void salvar();
        }}
      >
        <div className="space-y-2">
          <label className={formLabelClass}>Data</label>
          <DateInput ariaLabel="Data da transferência" value={valores.data} onChange={(v) => set('data', v ?? '')} />
        </div>
        <div className="space-y-2">
          <label className={formLabelClass}>Valor</label>
          <CurrencyInput aria-label="Valor" value={valores.valor} onChange={(v) => set('valor', v ?? 0)} className={formFieldClass} />
        </div>
        <div className="space-y-2">
          <label className={formLabelClass}>Conta de origem</label>
          <ComboBox
            aria-label="Conta de origem"
            value={valores.origemId}
            onChange={(v) => set('origemId', v || undefined)}
            options={contas.filter((c) => c.value !== valores.destinoId)}
            placeholder="Selecionar conta..."
          />
        </div>
        <div className="space-y-2">
          <label className={formLabelClass}>Conta de destino</label>
          <ComboBox
            aria-label="Conta de destino"
            value={valores.destinoId}
            onChange={(v) => set('destinoId', v || undefined)}
            options={contas.filter((c) => c.value !== valores.origemId)}
            placeholder="Selecionar conta..."
          />
        </div>
        <div className="sm:col-span-2 space-y-2">
          <label htmlFor="transferencia-observacao" className={formLabelClass}>Observação (opcional)</label>
          <input
            id="transferencia-observacao"
            className={formFieldClass}
            value={valores.observacao}
            onChange={(event) => set('observacao', event.target.value)}
            maxLength={500}
          />
        </div>
        {dirty && erro ? (
          <p role="alert" className="sm:col-span-2 text-xs font-semibold text-error">{erro}</p>
        ) : null}
        <div className="sm:col-span-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {dirty ? (
            <Button type="button" variant="secondary" onClick={() => setValores(iniciais)} disabled={saving} className="w-full sm:w-auto">
              Descartar
            </Button>
          ) : null}
          <Button type="submit" icon={<SaveOutlined />} disabled={!dirty || !!erro || saving} loading={saving} className="w-full sm:w-auto">
            Salvar
          </Button>
        </div>
      </form>
    </div>
  );
}
