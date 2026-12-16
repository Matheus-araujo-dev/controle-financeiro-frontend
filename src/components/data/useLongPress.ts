import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';

export const LONG_PRESS_DELAY = 450;
export const LONG_PRESS_MOVE_TOLERANCE = 10;

type Options = {
  /** Disparado ao segurar o dedo por `delay` ms sem mover. */
  onLongPress: () => void;
  delay?: number;
  moveTolerance?: number;
  disabled?: boolean;
};

/**
 * Toque longo (long-press) para elementos de lista no celular. Devolve handlers de ponteiro para
 * espalhar no elemento. Cancela ao rolar/mover mais que `moveTolerance` px, vibra (quando o aparelho
 * suporta) e engole o clique que vem logo depois do toque longo e o menu de contexto nativo.
 */
export function useLongPress({ onLongPress, delay = LONG_PRESS_DELAY, moveTolerance = LONG_PRESS_MOVE_TOLERANCE, disabled = false }: Options) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const callback = useRef(onLongPress);
  callback.current = onLongPress;

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const onPointerDown = useCallback((event: ReactPointerEvent) => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
    fired.current = false;
    cancel();
    start.current = { x: event.clientX, y: event.clientY };
    timer.current = setTimeout(() => {
      timer.current = null;
      start.current = null;
      fired.current = true;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(15);
      } catch {
        // sem vibração neste aparelho
      }
      callback.current();
    }, delay);
  }, [cancel, delay, disabled]);

  const onPointerMove = useCallback((event: ReactPointerEvent) => {
    if (!start.current) return;
    const dx = Math.abs(event.clientX - start.current.x);
    const dy = Math.abs(event.clientY - start.current.y);
    if (dx > moveTolerance || dy > moveTolerance) cancel();
  }, [cancel, moveTolerance]);

  /** Clique que encerra um toque longo não vale como toque normal. */
  const onClickCapture = useCallback((event: ReactMouseEvent) => {
    if (fired.current) {
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    }
  }, []);

  const onContextMenu = useCallback((event: ReactMouseEvent) => {
    if (!disabled) event.preventDefault();
  }, [disabled]);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClickCapture,
    onContextMenu,
  };
}
