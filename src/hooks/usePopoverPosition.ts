import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

type Compute = (rect: DOMRect, viewportWidth: number, viewportHeight: number) => CSSProperties;

/**
 * Posição `fixed` de um popup ancorado a um campo (ComboBox, DateInput — UX-W-12). Antes era
 * calculada uma vez ao abrir e a lista ficava descolada do campo ao rolar o modal/página ou
 * quando o teclado do celular redimensionava a área visível. Agora acompanha `scroll` (em
 * qualquer contêiner, via captura), `resize` e o `visualViewport`.
 */
export function usePopoverPosition(open: boolean, anchorRef: RefObject<HTMLElement | null>, compute: Compute): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({});
  const computeRef = useRef(compute);
  computeRef.current = compute;

  useLayoutEffect(() => {
    if (!open) return undefined;

    function update() {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const viewport = window.visualViewport;
      const height = viewport?.height ?? window.innerHeight;
      const width = viewport?.width ?? window.innerWidth;
      setStyle(computeRef.current(anchor.getBoundingClientRect(), width, height));
    }

    update();
    const viewport = window.visualViewport;
    document.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      document.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, [open, anchorRef]);

  return style;
}
