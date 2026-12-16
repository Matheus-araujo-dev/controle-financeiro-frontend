import { useCallback, useMemo, useState } from 'react';
import type { AppTableSelection } from './AppDataTable';

const idDaLinha = (record: object) => (record as { id: string }).id;

/**
 * Seleção múltipla que atravessa páginas: guarda a linha inteira por id. Devolve a prop
 * `selection` do AppDataTable e a lista selecionada, na ordem em que foi marcada.
 */
export function useSelecaoLote<T extends object>(opcoes: {
  getLabel: (record: T) => string;
  isSelectable?: (record: T) => boolean;
  /** Chave da linha (a mesma do `rowKey` da tabela); padrão: `id`. */
  getKey?: (record: T) => string;
}) {
  const [selecionadas, setSelecionadas] = useState<Map<string, T>>(() => new Map());
  const { getLabel, isSelectable } = opcoes;
  const getKey: (record: T) => string = opcoes.getKey ?? idDaLinha;

  const selection: AppTableSelection<T> = useMemo(() => ({
    selectedKeys: new Set(selecionadas.keys()),
    onClear: () => setSelecionadas(new Map()),
    getLabel,
    isSelectable,
    onChange: (keys, changed) => {
      setSelecionadas((atual) => {
        const next = new Map(atual);
        for (const record of changed) {
          const key = getKey(record);
          if (keys.has(key)) next.set(key, record); else next.delete(key);
        }
        return next;
      });
    }
  }), [selecionadas, getLabel, isSelectable, getKey]);

  const limpar = useCallback(() => setSelecionadas(new Map()), []);
  const itens = useMemo(() => [...selecionadas.values()], [selecionadas]);

  return { selection, itens, limpar };
}
