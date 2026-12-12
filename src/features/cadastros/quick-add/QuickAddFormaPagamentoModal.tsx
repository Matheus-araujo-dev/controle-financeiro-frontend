import { useState } from 'react';
import { ComboBox } from '../../../components/forms/ComboBox';
import { formFieldClass, formLabelClass, ToggleField } from '../../../components/forms/FormPrimitives';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import type { FormaPagamentoTipo } from '../../../types/cadastros';
import { QuickAddModal } from './QuickAddModal';
import { firstSchemaError, formaPagamentoSchema } from '../schemas';
import { isCartaoTipo } from '../forma-pagamento';

type Props = {
  open: boolean;
  onClose: () => void;
  onSuccess: (id: string, label: string) => void;
};

const tipoOptions: Array<{ label: string; value: FormaPagamentoTipo }> = [
  { label: 'Pix', value: 'Pix' },
  { label: 'Dinheiro', value: 'Dinheiro' },
  { label: 'Boleto', value: 'Boleto' },
  { label: 'Transferência', value: 'Transferencia' },
  { label: 'Débito', value: 'Debito' },
  { label: 'Crédito', value: 'Credito' },
  { label: 'Outro', value: 'Outro' }
];

export function QuickAddFormaPagamentoModal({ open, onClose, onSuccess }: Props) {
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<FormaPagamentoTipo>('Pix');
  const [baixarAutomaticamente, setBaixarAutomaticamente] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  async function handleSave() {
    const invalido = firstSchemaError(formaPagamentoSchema, { nome, tipo });
    if (invalido) {
      setError(invalido);
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      const result = await cadastrosApi.formasPagamento.criar({
        nome: nome.trim(),
        tipo,
        // Mesma regra do formulário completo: "é cartão" vem do tipo (BUG-26).
        ehCartao: isCartaoTipo(tipo),
        baixarAutomaticamente,
        ativo: true
      });
      onSuccess(result.id, result.nome);
      handleClose();
    } catch {
      setError('Falha ao salvar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setNome('');
    setTipo('Pix');
    setBaixarAutomaticamente(false);
    setError(undefined);
    onClose();
  }

  return (
    <QuickAddModal
      open={open}
      title="Nova Forma de Pagamento"
      icon="payments"
      error={error}
      loading={loading}
      submitDisabled={!nome.trim()}
      onClose={handleClose}
      onSubmit={handleSave}
    >
      <div className="space-y-2">
        <label className={formLabelClass}>Nome</label>
        <input
          autoFocus
          value={nome}
          onChange={(event) => setNome(event.target.value)}
          placeholder="Ex: Pix Pessoal, Nubank Débito"
          className={formFieldClass}
        />
      </div>

      <div className="space-y-2">
        <label className={formLabelClass}>Tipo</label>
        <ComboBox aria-label="Tipo" value={tipo} onChange={(value) => setTipo(value as FormaPagamentoTipo)} options={tipoOptions} />
      </div>

      {isCartaoTipo(tipo) ? (
        <p className="text-xs text-on-surface-variant">Este tipo é tratado como cartão: as compras entram na fatura do cartão.</p>
      ) : null}

      <ToggleField checked={baixarAutomaticamente} onChange={setBaixarAutomaticamente} label="Baixa automática" description="Liquida ao lançar" />
    </QuickAddModal>
  );
}
