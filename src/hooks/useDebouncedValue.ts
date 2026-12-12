import { useEffect, useState } from 'react';

/**
 * Valor que só acompanha `value` depois de `delay` ms sem mudanças. Com `shouldDebounce`, mudanças
 * que não precisam de espera (troca de página, seleção) passam na hora.
 */
export function useDebouncedValue<T>(value: T, delay = 300, shouldDebounce?: (current: T, next: T) => boolean): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    if (Object.is(debounced, value)) return;
    if (shouldDebounce && !shouldDebounce(debounced, value)) {
      setDebounced(value);
      return;
    }
    const timeout = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timeout);
    // `shouldDebounce` é uma regra fixa por tela; não precisa reiniciar a espera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, delay, debounced]);

  return debounced;
}

/** Só texto mudou (busca, descrição...)? Então vale esperar a digitação parar. */
export function onlyTextChanged<T extends object>(current: T, next: T) {
  const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
  let changed = false;
  for (const key of keys) {
    const a = (current as Record<string, unknown>)[key];
    const b = (next as Record<string, unknown>)[key];
    if (Object.is(a, b)) continue;
    const textual = (a === undefined || typeof a === 'string') && (b === undefined || typeof b === 'string');
    if (!textual && key !== 'page') return false;
    if (textual) changed = true;
  }
  return changed;
}

/**
 * PERF-02: filtros de lista para a query — texto espera 300 ms sem digitação (antes uma requisição por tecla,
 * porque `useDeferredValue` adia só o render); página, selects e datas aplicam na hora.
 */
export function useDebouncedFilters<T extends object>(filters: T, delay = 300): T {
  return useDebouncedValue(filters, delay, onlyTextChanged);
}
