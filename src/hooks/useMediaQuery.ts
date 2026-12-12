import { useEffect, useState } from 'react';

function matches(query: string) {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false;
}

/** Acompanha uma media query (ex.: `(max-width: 1023px)`) e re-renderiza quando ela muda. */
export function useMediaQuery(query: string) {
  const [value, setValue] = useState(() => matches(query));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const update = () => setValue(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, [query]);

  return value;
}

/** Mesmo breakpoint das tabelas: abaixo de `lg` (1024 px) o layout é o compacto/mobile. */
export const COMPACT_VIEWPORT_QUERY = '(max-width: 1023px)';
