import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { CodigoPagamentoField } from '../../components/pagamento/CodigoPagamentoField';
import { CopiarCodigoButton } from '../../components/pagamento/CopiarCodigoButton';
import { analisarCodigoPagamento, descreverTipoCodigo, formatarCodigoParaExibir } from '../../shared/codigo-pagamento';
import { financeiroApi } from '../../services/http/financeiro-api';
import type { FaturaDetalhe } from '../../types/financeiro';
import { temPapel, usePapelAtual } from '../../security/papel';

type Props = {
  fatura: Pick<FaturaDetalhe, 'id' | 'statusCodigo' | 'codigoPagamento' | 'tipoCodigoPagamento' | 'valorTotal' | 'dataVencimento'>;
  onAtualizada: (fatura: FaturaDetalhe) => void;
};

/**
 * Código de pagamento da fatura fechada ou paga (linha digitável, código de barras ou Pix copia e
 * cola): exibe com "Copiar" e permite editar/remover. A validação é a mesma das contas a pagar
 * (o backend é quem garante); o código não muda valor nem status da fatura. Editar/Remover valem
 * para Administrador e Membro (decisão do dono, igual ao PUT da API e ao MCP); Visualizador só copia.
 */
export function FaturaCodigoPagamentoCard({ fatura, onAtualizada }: Props) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState('');
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [erro, setErro] = useState<string>();
  const podeEditar = temPapel(usePapelAtual(), 'Membro');

  const salvar = useMutation({
    mutationFn: (codigo: string | null) => financeiroApi.faturas.definirCodigoPagamento(fatura.id, codigo),
    onSuccess: (resposta) => {
      setEditando(false);
      setConfirmarRemocao(false);
      setErro(undefined);
      onAtualizada(resposta);
    },
    onError: (err) => setErro(err instanceof Error ? err.message : 'Falha ao salvar o código de pagamento.')
  });

  if (fatura.statusCodigo !== 'FECHADA' && fatura.statusCodigo !== 'PAGA') return null;

  const codigo = fatura.codigoPagamento ?? null;
  const analise = valor.trim() ? analisarCodigoPagamento(valor.trim()) : null;
  const podeSalvar = analise?.ok === true && !salvar.isPending;

  return (
    <section aria-label="Código de pagamento da fatura" className="space-y-3 rounded-2xl border border-on-surface/6 bg-surface-container-low p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Código de pagamento</p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {codigo ? descreverTipoCodigo(fatura.tipoCodigoPagamento) : 'Boleto (linha digitável ou código de barras) ou Pix copia e cola da fatura.'}
          </p>
        </div>
        {codigo && !editando ? <CopiarCodigoButton codigo={codigo} /> : null}
      </div>

      {editando ? (
        <div className="space-y-3">
          <CodigoPagamentoField
            value={valor}
            onChange={setValor}
            error={erro}
            referencia={{ valor: fatura.valorTotal, vencimento: fatura.dataVencimento }}
            inputClassName="h-10 rounded-xl border border-on-surface/12 bg-surface px-3 text-sm text-on-surface"
          ajuda="Linha digitável, código de barras ou Pix copia e cola da fatura."
          />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button type="button" variant="ghost" size="md" onClick={() => { setEditando(false); setErro(undefined); }}>
              Cancelar
            </Button>
            <Button type="button" variant="secondary" size="md" disabled={!podeSalvar} loading={salvar.isPending}
              onClick={() => analise?.ok && salvar.mutate(analise.valor.codigo)}>
              Salvar código
            </Button>
          </div>
        </div>
      ) : (
        <>
          {codigo ? (
            <p data-testid="fatura-codigo-pagamento" className="break-all rounded-xl bg-surface-container px-3 py-2 font-mono text-sm font-semibold text-on-surface select-all">
              {formatarCodigoParaExibir(codigo)}
            </p>
          ) : (
            <p className="text-sm text-on-surface-variant">Nenhum código informado.</p>
          )}
          {erro ? <p role="alert" className="text-xs font-semibold text-error">{erro}</p> : null}
          {podeEditar ? <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            {codigo ? (
              <Button type="button" variant="ghost" size="md" disabled={salvar.isPending} onClick={() => setConfirmarRemocao(true)}
                icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">delete</span>}>
                Remover
              </Button>
            ) : null}
            <Button type="button" variant="secondary" size="md" className={codigo ? '' : 'col-span-2'}
              onClick={() => { setValor(codigo ?? ''); setErro(undefined); setEditando(true); }}
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">edit</span>}>
              {codigo ? 'Editar código' : 'Informar código'}
            </Button>
          </div> : null}
        </>
      )}

      <ConfirmDialog
        open={confirmarRemocao}
        title="Remover o código de pagamento?"
        body="O código sai da fatura e da conta a pagar da fatura. Valor e status não mudam."
        icon="delete"
        confirmLabel="Remover código"
        loading={salvar.isPending}
        onClose={() => setConfirmarRemocao(false)}
        onConfirm={() => salvar.mutate(null)}
      />
    </section>
  );
}
