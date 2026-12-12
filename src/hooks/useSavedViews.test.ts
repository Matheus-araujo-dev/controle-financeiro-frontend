import { renderHook, act } from '@testing-library/react';
import { useSavedViews } from './useSavedViews';

type MockUser = { userId: string; workspace?: { id: string } | null } | null;
const authState = vi.hoisted(() => ({ currentUser: null as MockUser }));

vi.mock('../store/auth-store', () => ({
  useAuthStore: (selector: (s: { currentUser: MockUser }) => unknown) => selector(authState)
}));

describe('useSavedViews', () => {
  beforeEach(() => {
    localStorage.clear();
    authState.currentUser = { userId: 'user-123', workspace: { id: 'w1' } };
  });

  it('grava as visões em chave escopada por usuário e espaço', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      result.current.saveView('Vencidas', { statusCodigo: ['VENCIDA'] });
    });

    expect(localStorage.getItem('saved-views:user-123:w1:contas-pagar')).toContain('Vencidas');
  });

  it('não mostra visões de outro espaço nem de outro usuário', () => {
    const { result, unmount } = renderHook(() => useSavedViews('contas-pagar'));
    act(() => {
      result.current.saveView('Do espaço 1', { search: 'x' });
    });
    unmount();

    authState.currentUser = { userId: 'user-123', workspace: { id: 'w2' } };
    expect(renderHook(() => useSavedViews('contas-pagar')).result.current.views).toEqual([]);

    authState.currentUser = { userId: 'outro', workspace: { id: 'w1' } };
    expect(renderHook(() => useSavedViews('contas-pagar')).result.current.views).toEqual([]);
  });

  it('ignora a chave antiga sem espaço', () => {
    localStorage.setItem('saved-views:user-123:contas-pagar', JSON.stringify([{ id: '1', name: 'Antiga', filters: {}, createdAt: '' }]));
    const { result } = renderHook(() => useSavedViews('contas-pagar'));
    expect(result.current.views).toEqual([]);
  });

  it('sem usuário não lê nem grava visões', () => {
    authState.currentUser = null;
    const { result } = renderHook(() => useSavedViews('contas-pagar'));
    act(() => {
      result.current.saveView('Sem sessão', {});
    });
    expect(result.current.views).toEqual([]);
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it('starts with empty views', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));
    expect(result.current.views).toEqual([]);
  });

  it('saves a view and retrieves it', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      result.current.saveView('Vencidas do mês', { statusCodigo: ['VENCIDA'] });
    });

    expect(result.current.views).toHaveLength(1);
    expect(result.current.views[0].name).toBe('Vencidas do mês');
    expect(result.current.views[0].filters).toEqual({ statusCodigo: ['VENCIDA'] });
  });

  it('updates an existing view with the same name', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      result.current.saveView('Minhas contas', { statusCodigo: ['PENDENTE'] });
    });

    act(() => {
      result.current.saveView('Minhas contas', { statusCodigo: ['VENCIDA'], search: 'aluguel' });
    });

    expect(result.current.views).toHaveLength(1);
    expect(result.current.views[0].filters).toEqual({ statusCodigo: ['VENCIDA'], search: 'aluguel' });
  });

  it('deletes a view by id', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      result.current.saveView('Visão A', { statusCodigo: ['PENDENTE'] });
      result.current.saveView('Visão B', { statusCodigo: ['VENCIDA'] });
    });

    const idToDelete = result.current.views[0].id;

    act(() => {
      result.current.deleteView(idToDelete);
    });

    expect(result.current.views).toHaveLength(1);
    expect(result.current.views[0].name).toBe('Visão B');
  });

  it('renames a view', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      result.current.saveView('Nome antigo', { statusCodigo: ['PENDENTE'] });
    });

    const viewId = result.current.views[0].id;

    act(() => {
      result.current.renameView(viewId, 'Nome novo');
    });

    expect(result.current.views[0].name).toBe('Nome novo');
  });

  it('persists views across hook re-renders', () => {
    const { result, unmount } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      result.current.saveView('Persistente', { search: 'teste' });
    });

    unmount();

    const { result: result2 } = renderHook(() => useSavedViews('contas-pagar'));
    expect(result2.current.views).toHaveLength(1);
    expect(result2.current.views[0].name).toBe('Persistente');
  });

  it('isolates views by module key', () => {
    const { result: pagar } = renderHook(() => useSavedViews('contas-pagar'));
    const { result: receber } = renderHook(() => useSavedViews('contas-receber'));

    act(() => {
      pagar.current.saveView('Só em pagar', { statusCodigo: ['PENDENTE'] });
    });

    expect(pagar.current.views).toHaveLength(1);
    expect(receber.current.views).toHaveLength(0);
  });

  it('limits to MAX_VIEWS (20) by removing oldest', () => {
    const { result } = renderHook(() => useSavedViews('contas-pagar'));

    act(() => {
      for (let i = 0; i < 22; i++) {
        result.current.saveView(`Visão ${i}`, { index: i });
      }
    });

    expect(result.current.views).toHaveLength(20);
    expect(result.current.views[0].name).toBe('Visão 2');
    expect(result.current.views[19].name).toBe('Visão 21');
  });
});
