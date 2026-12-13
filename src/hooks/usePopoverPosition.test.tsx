import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { usePopoverPosition } from './usePopoverPosition';

function Probe({ open }: { open: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const style = usePopoverPosition(open, ref, (rect) => ({ position: 'fixed', top: rect.bottom + 4, left: rect.left }));
  return (
    <>
      <div ref={ref} data-testid="anchor" />
      <div data-testid="popup" style={style} />
    </>
  );
}

function mockRect(el: HTMLElement, top: number) {
  el.getBoundingClientRect = () => ({ top, bottom: top + 40, left: 10, right: 210, width: 200, height: 40, x: 10, y: top, toJSON: () => ({}) });
}

describe('usePopoverPosition (UX-W-12)', () => {
  it('posiciona ao abrir e acompanha a rolagem e o redimensionamento', () => {
    const { rerender } = render(<Probe open={false} />);
    mockRect(screen.getByTestId('anchor'), 100);
    rerender(<Probe open />);
    expect(screen.getByTestId('popup').style.top).toBe('144px');

    mockRect(screen.getByTestId('anchor'), 20);
    act(() => { document.dispatchEvent(new Event('scroll')); });
    expect(screen.getByTestId('popup').style.top).toBe('64px');

    mockRect(screen.getByTestId('anchor'), 300);
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(screen.getByTestId('popup').style.top).toBe('344px');
  });

  it('não escuta eventos com o popup fechado', () => {
    const spy = vi.spyOn(window, 'addEventListener');
    render(<Probe open={false} />);
    expect(spy.mock.calls.some(([type]) => type === 'scroll' || type === 'resize')).toBe(false);
    spy.mockRestore();
  });
});
