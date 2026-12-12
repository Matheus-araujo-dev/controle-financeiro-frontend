import { renderHook, act } from '@testing-library/react';
import { usePersistedFilters } from './usePersistedFilters';

type MockUser = { userId: string; workspace?: { id: string } | null; familia?: { id: string } | null } | null;
const authState = vi.hoisted(() => ({ currentUser: null as MockUser }));

vi.mock('../store/auth-store', () => ({
  useAuthStore: (selector: (s: { currentUser: MockUser }) => unknown) => selector(authState)
}));

const defaults = { page: 1, pageSize: 20, search: '' };

describe('usePersistedFilters', () => {
  beforeEach(() => {
    sessionStorage.clear();
    authState.currentUser = { userId: 'u1', workspace: { id: 'w1' } };
  });

  it('grava os filtros em chave escopada por usuário e espaço', () => {
    const { result } = renderHook(() => usePersistedFilters('filters:faturas', defaults));

    act(() => {
      result.current.setFilters((prev) => ({ ...prev, search: 'aluguel' }));
    });

    expect(JSON.parse(sessionStorage.getItem('filters:u1:w1:faturas') ?? 'null')).toEqual({ ...defaults, search: 'aluguel' });
    expect(sessionStorage.getItem('filters:faturas')).toBeNull();
    expect(result.current.isModified).toBe(true);
  });

  it('não reaplica filtros de outro espaço nem de outro usuário', () => {
    sessionStorage.setItem('filters:u1:w1:faturas', JSON.stringify({ ...defaults, search: 'do espaço 1' }));

    expect(renderHook(() => usePersistedFilters('filters:faturas', defaults)).result.current.filters.search).toBe('do espaço 1');

    authState.currentUser = { userId: 'u1', workspace: { id: 'w2' } };
    expect(renderHook(() => usePersistedFilters('filters:faturas', defaults)).result.current.filters).toEqual(defaults);

    authState.currentUser = { userId: 'u2', workspace: { id: 'w1' } };
    expect(renderHook(() => usePersistedFilters('filters:faturas', defaults)).result.current.filters).toEqual(defaults);
  });

  it('ignora a chave antiga sem escopo', () => {
    sessionStorage.setItem('filters:faturas', JSON.stringify({ ...defaults, search: 'antigo' }));
    const { result } = renderHook(() => usePersistedFilters('filters:faturas', defaults));
    expect(result.current.filters).toEqual(defaults);
  });

  it('usa a família quando não há workspace', () => {
    authState.currentUser = { userId: 'u1', familia: { id: 'f1' } };
    const { result } = renderHook(() => usePersistedFilters('filters:recorrencias', defaults));
    act(() => {
      result.current.setFilters({ ...defaults, search: 'x' });
    });
    expect(sessionStorage.getItem('filters:u1:f1:recorrencias')).not.toBeNull();
  });

  it('sem usuário mantém os filtros só em memória', () => {
    authState.currentUser = null;
    const { result } = renderHook(() => usePersistedFilters('filters:faturas', defaults));
    act(() => {
      result.current.setFilters({ ...defaults, search: 'x' });
    });
    expect(result.current.filters.search).toBe('x');
    expect(Object.keys(sessionStorage)).toEqual([]);
  });

  it('aplica overrides da URL e limpa para o padrão', () => {
    const { result } = renderHook(() => usePersistedFilters('filters:faturas', defaults, { search: 'url' }));
    expect(result.current.filters.search).toBe('url');
    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.filters).toEqual(defaults);
    expect(result.current.isModified).toBe(false);
  });
});
