import { useCallback, useEffect, useRef } from 'react';

/**
 * Pilha dos modais abertos (R2-FE-12). Cada modal registra `keydown` em `document`; sem
 * coordenação, um Esc no modal de cima também agia no de baixo (fechava o cadastro rápido e, no
 * mesmo evento, abria "Descartar dados?" no lançamento rápido). Só o modal do topo trata teclado.
 */
const stack: symbol[] = [];

export function useModalLayer(open: boolean): () => boolean {
  const id = useRef<symbol | null>(null);
  if (id.current === null) id.current = Symbol('modal');

  useEffect(() => {
    if (!open) return undefined;
    const layer = id.current!;
    stack.push(layer);
    return () => {
      const index = stack.lastIndexOf(layer);
      if (index >= 0) stack.splice(index, 1);
    };
  }, [open]);

  return useCallback(() => stack.length === 0 || stack[stack.length - 1] === id.current, []);
}

/** Há algum modal aberto? Atalhos globais de teclado ficam suspensos enquanto houver. */
export function hasOpenModal(): boolean {
  return stack.length > 0;
}
