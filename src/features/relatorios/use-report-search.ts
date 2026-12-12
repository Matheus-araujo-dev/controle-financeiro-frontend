import { useDebouncedValue } from '../../hooks/useDebouncedValue';

/** Busca de texto dos relatórios com 300 ms de espera (mesma regra das listas, ver `hooks/useDebouncedValue`). */
export function useReportSearch(value: string, delay = 300) {
  return useDebouncedValue(value, delay);
}
