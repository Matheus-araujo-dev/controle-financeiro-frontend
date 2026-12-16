import { afterEach, describe, expect, it, vi } from 'vitest';

import { forceUpdate } from './forceUpdate';

describe('forceUpdate', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('manda SKIP_WAITING ao SW em espera e recarrega no controllerchange', async () => {
    const listeners: Record<string, () => void> = {};
    const postMessage = vi.fn();
    const sw = {
      addEventListener: (e: string, cb: () => void) => { listeners[e] = cb; },
      getRegistration: vi.fn().mockResolvedValue({ waiting: { postMessage } }),
      getRegistrations: vi.fn().mockResolvedValue([]),
    };
    Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true });
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { reload }, configurable: true });

    await forceUpdate(vi.fn().mockResolvedValue(undefined));
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    listeners.controllerchange();
    listeners.controllerchange();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('desregistra e limpa cache quando o SW não assume', async () => {
    vi.useFakeTimers();
    const unregister = vi.fn().mockResolvedValue(true);
    const sw = {
      addEventListener: vi.fn(),
      getRegistration: vi.fn().mockResolvedValue({ waiting: null }),
      getRegistrations: vi.fn().mockResolvedValue([{ unregister }]),
    };
    Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true });
    const del = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', { keys: vi.fn().mockResolvedValue(['a']), delete: del });
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { reload }, configurable: true });

    await forceUpdate(vi.fn().mockResolvedValue(undefined));
    await vi.advanceTimersByTimeAsync(4000);
    expect(unregister).toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith('a');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
