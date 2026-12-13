import { prefersCompactReport } from './prefersCompactReport';

describe('prefersCompactReport (UX-W-24)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('usa a largura da tela, não o modo standalone', () => {
    const spy = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) => ({ matches: query === '(max-width: 1023px)' }) as MediaQueryList
    );
    expect(prefersCompactReport()).toBe(true);
    expect(spy).toHaveBeenCalledWith('(max-width: 1023px)');
  });

  it('desktop (mesmo instalado como PWA) recebe o relatório paisagem', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) => ({ matches: query === '(display-mode: standalone)' }) as MediaQueryList
    );
    expect(prefersCompactReport()).toBe(false);
  });
});
