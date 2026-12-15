import { useEffect, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { ComboBox, type ComboBoxOption } from '../forms/ComboBox';

type Props = {
  open: boolean;
  quantidade: number;
  carregarOpcoes: () => Promise<ComboBoxOption[]>;
  onClose: () => void;
  onEscolher: (contaGerencialId: string) => void;
};

/** Primeiro passo do "alterar categoria" em lote: escolher a categoria nova. */
export function EscolherCategoriaDialog({ open, quantidade, carregarOpcoes, onClose, onEscolher }: Props) {
  const [opcoes, setOpcoes] = useState<ComboBoxOption[]>([]);
  const [categoria, setCategoria] = useState('');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!open) return;
    let ativo = true;
    setCategoria('');
    setCarregando(true);
    carregarOpcoes()
      .then((lista) => { if (ativo) setOpcoes(lista); })
      .catch(() => { if (ativo) setOpcoes([]); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [open, carregarOpcoes]);

  return (
    <ConfirmDialog
      open={open}
      title="Alterar categoria"
      eyebrow="Operação em lote"
      icon="label"
      body={`Escolha a categoria para ${quantidade} ${quantidade === 1 ? 'lançamento' : 'lançamentos'}. O rateio passa a ser 100% nela.`}
      confirmLabel="Continuar"
      loading={carregando}
      confirmDisabled={!categoria}
      onClose={onClose}
      onConfirm={() => onEscolher(categoria)}
    >
      <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant" htmlFor="lote-categoria">Categoria</label>
      <ComboBox id="lote-categoria" options={opcoes} value={categoria} placeholder="Selecione a categoria" onChange={setCategoria} />
    </ConfirmDialog>
  );
}
