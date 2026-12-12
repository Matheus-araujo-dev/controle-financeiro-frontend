import { act, renderHook } from '@testing-library/react';
import { onlyTextChanged, useDebouncedFilters, useDebouncedValue } from './useDebouncedValue';

describe('useDebouncedValue / useDebouncedFilters (PERF-02)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('só repassa o texto depois de parar de digitar', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 300), { initialProps: { value: 'c' } });
    for (const value of ['cl', 'cli', 'clie', 'client', 'cliente']) {
      rerender({ value });
      act(() => vi.advanceTimersByTime(100));
    }
    expect(result.current).toBe('c');
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe('cliente');
  });

  it('filtros: digitação espera, troca de página e de select aplicam na hora', () => {
    const inicial = { page: 1, pageSize: 20, search: '', status: undefined as string[] | undefined };
    const { result, rerender } = renderHook(({ filters }) => useDebouncedFilters(filters), { initialProps: { filters: inicial } });

    rerender({ filters: { ...inicial, search: 'merc' } });
    expect(result.current.search).toBe('');
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.search).toBe('merc');

    const pagina2 = { ...result.current, page: 2 };
    rerender({ filters: pagina2 });
    expect(result.current.page).toBe(2);

    const comStatus = { ...pagina2, page: 1, status: ['PENDENTE'] };
    rerender({ filters: comStatus });
    expect(result.current.status).toEqual(['PENDENTE']);
  });

  it('onlyTextChanged considera só campos de texto (a página volta junto com a busca)', () => {
    expect(onlyTextChanged({ page: 3, search: 'a' }, { page: 1, search: 'ab' })).toBe(true);
    expect(onlyTextChanged({ page: 1, search: 'a' }, { page: 2, search: 'a' })).toBe(false);
    expect(onlyTextChanged({ ativo: true, search: 'a' }, { ativo: false, search: 'a' })).toBe(false);
  });
});
