import { act, fireEvent, render, screen } from '@testing-library/react';
import { useLongPress } from './useLongPress';

function Alvo({ onLongPress, onClick }: { onLongPress: () => void; onClick?: () => void }) {
  const handlers = useLongPress({ onLongPress });
  return <div data-testid="alvo" {...handlers} onClick={onClick}>card</div>;
}

describe('useLongPress', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('dispara após 450 ms segurando, vibra e engole o clique seguinte', () => {
    const onLongPress = vi.fn();
    const onClick = vi.fn();
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    render(<Alvo onLongPress={onLongPress} onClick={onClick} />);
    const alvo = screen.getByTestId('alvo');

    fireEvent.pointerDown(alvo, { clientX: 10, clientY: 10, pointerType: 'touch' });
    act(() => { vi.advanceTimersByTime(449); });
    expect(onLongPress).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalled();

    fireEvent.pointerUp(alvo);
    fireEvent.click(alvo);
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(alvo);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('cancela ao mover mais de 10 px (rolagem) ou soltar antes do tempo', () => {
    const onLongPress = vi.fn();
    render(<Alvo onLongPress={onLongPress} />);
    const alvo = screen.getByTestId('alvo');

    fireEvent.pointerDown(alvo, { clientX: 10, clientY: 10, pointerType: 'touch' });
    fireEvent.pointerMove(alvo, { clientX: 15, clientY: 18 });
    act(() => { vi.advanceTimersByTime(200); });
    fireEvent.pointerMove(alvo, { clientX: 10, clientY: 25 });
    act(() => { vi.advanceTimersByTime(500); });
    expect(onLongPress).not.toHaveBeenCalled();

    fireEvent.pointerDown(alvo, { clientX: 10, clientY: 10, pointerType: 'touch' });
    act(() => { vi.advanceTimersByTime(300); });
    fireEvent.pointerUp(alvo);
    act(() => { vi.advanceTimersByTime(500); });
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('bloqueia o menu de contexto nativo', () => {
    render(<Alvo onLongPress={vi.fn()} />);
    const evento = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    screen.getByTestId('alvo').dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
  });
});
