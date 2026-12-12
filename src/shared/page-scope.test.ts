import { pageScopeNote } from './page-scope';

describe('pageScopeNote', () => {
  it('avisa quando a lista tem mais itens que a página', () => {
    expect(pageScopeNote(20, 30)).toBe('Nesta página: 20 de 30');
  });

  it('não avisa quando todos os itens estão na página', () => {
    expect(pageScopeNote(30, 30)).toBeUndefined();
    expect(pageScopeNote(5, undefined)).toBeUndefined();
  });
});
