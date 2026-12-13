import { useEffect, useState } from 'react';

export type VisualViewportBox = { top: number; height: number };

function read(): VisualViewportBox | null {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  return vv ? { top: vv.offsetTop, height: vv.height } : null;
}

/**
 * Área realmente visível da tela (PROD-09/UX-M-07). Com o teclado aberto no celular, `100dvh` ainda
 * inclui a parte coberta; posicionar o sheet por esta caixa mantém o rodapé de ações acima do teclado.
 * Devolve `null` quando o navegador não expõe `visualViewport` ou quando `enabled` é falso.
 */
export function useVisualViewport(enabled: boolean): VisualViewportBox | null {
  const [box, setBox] = useState<VisualViewportBox | null>(() => (enabled ? read() : null));

  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!enabled || !vv) {
      setBox(null);
      return undefined;
    }
    const update = () => setBox(read());
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [enabled]);

  return box;
}
