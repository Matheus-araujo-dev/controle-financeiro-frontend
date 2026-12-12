import { readFavorites, toggleFavorite } from './sidebar-favorites';

describe('favoritos da sidebar (PROD-04)', () => {
  beforeEach(() => localStorage.clear());

  it('adiciona e remove um item', () => {
    expect(toggleFavorite([], '/faturas')).toEqual(['/faturas']);
    expect(toggleFavorite(['/faturas', '/agenda'], '/faturas')).toEqual(['/agenda']);
  });

  it('guarda no máximo 6, descartando o mais antigo', () => {
    const many = ['/a', '/b', '/c', '/d', '/e', '/f'];
    expect(toggleFavorite(many, '/g')).toEqual(['/b', '/c', '/d', '/e', '/f', '/g']);
  });

  it('ignora storage corrompido', () => {
    localStorage.setItem('sidebar-favoritos', '{x');
    expect(readFavorites()).toEqual([]);
    localStorage.setItem('sidebar-favoritos', JSON.stringify(['/a', 3]));
    expect(readFavorites()).toEqual(['/a']);
  });
});
