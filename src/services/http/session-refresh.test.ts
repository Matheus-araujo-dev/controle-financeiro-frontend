import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  REFRESH_LOCK_NAME,
  REJECTION_MEMO_MS,
  clearSessionRefreshRejection,
  refreshSessionOnce,
  resetSessionRefreshForTests
} from './session-refresh';
import type { AuthTokenResponse } from '../../types/auth';

const tokens = { accessToken: 'novo' } as AuthTokenResponse;

function refused(status = 401) {
  return new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, {
    status, statusText: '', headers: {}, config: {} as InternalAxiosRequestConfig, data: {}
  });
}

describe('refreshSessionOnce (BUG-36)', () => {
  const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');

  afterEach(() => {
    resetSessionRefreshForTests();
    if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
    else delete (navigator as { locks?: unknown }).locks;
    vi.useRealTimers();
  });

  it('compartilha uma única renovação entre chamadas concorrentes da mesma aba', async () => {
    const request = vi.fn().mockResolvedValue(tokens);
    const [a, b] = await Promise.all([refreshSessionOnce(request), refreshSessionOnce(request)]);
    expect(a).toBe(tokens);
    expect(b).toBe(tokens);
    expect(request).toHaveBeenCalledOnce();
  });

  it('serializa a renovação entre abas pelo Web Lock cf-refresh', async () => {
    const lockRequest = vi.fn((_name: string, task: () => Promise<unknown>) => task());
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: lockRequest } });
    const request = vi.fn().mockResolvedValue(tokens);

    await expect(refreshSessionOnce(request)).resolves.toBe(tokens);

    expect(lockRequest).toHaveBeenCalledWith(REFRESH_LOCK_NAME, expect.any(Function));
    expect(request).toHaveBeenCalledOnce();
  });

  it('não repete a renovação depois de uma recusa (401)', async () => {
    const request = vi.fn().mockRejectedValue(refused());
    await expect(refreshSessionOnce(request)).rejects.toBeInstanceOf(AxiosError);
    expect(request).toHaveBeenCalledOnce();
  });

  it('chamadas concorrentes recusadas disparam um único POST /auth/refresh', async () => {
    const request = vi.fn().mockRejectedValue(refused());
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => refreshSessionOnce(request)));
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(request).toHaveBeenCalledOnce();
  });

  it('após uma recusa, novas renovações falham sem ir à rede até expirar o período', async () => {
    vi.useFakeTimers();
    const request = vi.fn().mockRejectedValueOnce(refused(403)).mockResolvedValue(tokens);
    await expect(refreshSessionOnce(request)).rejects.toBeInstanceOf(AxiosError);
    await expect(refreshSessionOnce(request)).rejects.toBeInstanceOf(AxiosError);
    expect(request).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(REJECTION_MEMO_MS);
    await expect(refreshSessionOnce(request)).resolves.toBe(tokens);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('um login bem-sucedido libera a renovação recusada', async () => {
    const request = vi.fn().mockRejectedValueOnce(refused()).mockResolvedValue(tokens);
    await expect(refreshSessionOnce(request)).rejects.toBeInstanceOf(AxiosError);
    clearSessionRefreshRejection();
    await expect(refreshSessionOnce(request)).resolves.toBe(tokens);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('falha de rede não bloqueia novas renovações', async () => {
    const request = vi.fn().mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK')).mockResolvedValue(tokens);
    await expect(refreshSessionOnce(request)).rejects.toBeInstanceOf(AxiosError);
    await expect(refreshSessionOnce(request)).resolves.toBe(tokens);
  });

  it('não repete quando a falha é de rede (a sessão continua válida)', async () => {
    const request = vi.fn().mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));
    await expect(refreshSessionOnce(request)).rejects.toBeInstanceOf(AxiosError);
    expect(request).toHaveBeenCalledOnce();
  });

  it('libera uma nova renovação depois que a anterior termina', async () => {
    const request = vi.fn().mockResolvedValue(tokens);
    await refreshSessionOnce(request);
    await refreshSessionOnce(request);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
