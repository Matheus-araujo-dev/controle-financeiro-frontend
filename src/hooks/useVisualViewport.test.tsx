import { act, renderHook } from '@testing-library/react';
import { useVisualViewport } from './useVisualViewport';

class FakeViewport extends EventTarget {
  offsetTop = 0;
  height = 800;
}

describe('useVisualViewport (PROD-09)', () => {
  const original = window.visualViewport;
  afterEach(() => Object.defineProperty(window, 'visualViewport', { value: original, configurable: true }));

  it('acompanha a área visível quando o teclado abre', () => {
    const vv = new FakeViewport();
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    const { result } = renderHook(() => useVisualViewport(true));
    expect(result.current).toEqual({ top: 0, height: 800 });
    act(() => {
      vv.height = 420;
      vv.offsetTop = 30;
      vv.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toEqual({ top: 30, height: 420 });
  });

  it('não mede quando desligado', () => {
    Object.defineProperty(window, 'visualViewport', { value: new FakeViewport(), configurable: true });
    const { result } = renderHook(() => useVisualViewport(false));
    expect(result.current).toBeNull();
  });
});
