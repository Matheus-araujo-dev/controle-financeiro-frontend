import { fetchPageRange, loadAllPages } from './load-all-pages';

describe('fetchPageRange / loadAllPages (R2-FE-26)', () => {
  it('busca as páginas restantes em paralelo, com limite, e devolve em ordem', async () => {
    let ativos = 0;
    let pico = 0;
    const fetchPage = vi.fn(async (page: number) => {
      ativos += 1;
      pico = Math.max(pico, ativos);
      await new Promise((resolve) => setTimeout(resolve, page % 2 === 0 ? 8 : 2));
      ativos -= 1;
      return page;
    });
    await expect(fetchPageRange(2, 10, fetchPage, 3)).resolves.toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(pico).toBe(3);
    await expect(fetchPageRange(2, 1, fetchPage)).resolves.toEqual([]);
  });

  it('para de pedir páginas depois da primeira falha', async () => {
    const fetchPage = vi.fn(async (page: number) => {
      if (page === 2) throw new Error('falhou');
      return page;
    });
    await expect(fetchPageRange(2, 40, fetchPage, 1)).rejects.toThrow('falhou');
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('junta todas as páginas e recusa total alterado no meio da consulta', async () => {
    const page = (n: number, total = 5) => ({ items: n === 3 ? [5] : [n * 2 - 1, n * 2], totalPages: 3, totalItems: total, summary: 'resumo' });
    await expect(loadAllPages(async (n) => page(n))).resolves.toEqual({ items: [1, 2, 3, 4, 5], totalPages: 3, totalItems: 5, summary: 'resumo' });
    await expect(loadAllPages(async (n) => page(n, n === 2 ? 6 : 5))).rejects.toThrow('alterados durante a consulta');
    await expect(loadAllPages(async (n) => ({ ...page(n), items: n === 3 ? [] : page(n).items }))).rejects.toThrow('incompletos');
  });
});
