import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelarPushDoAparelho } from './push-cleanup';

const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');

function mockServiceWorker(value: unknown) {
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value });
}

afterEach(() => {
  if (original) Object.defineProperty(navigator, 'serviceWorker', original);
  else delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

describe('cancelarPushDoAparelho (R2-FE-43)', () => {
  it('cancela a inscrição existente do navegador', async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true);
    mockServiceWorker({
      getRegistration: vi.fn().mockResolvedValue({ pushManager: { getSubscription: vi.fn().mockResolvedValue({ unsubscribe }) } })
    });
    await expect(cancelarPushDoAparelho()).resolves.toBe(true);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('remove o registro no servidor com o endpoint antes de cancelar no navegador', async () => {
    const ordem: string[] = [];
    const unsubscribe = vi.fn().mockImplementation(async () => { ordem.push('navegador'); return true; });
    mockServiceWorker({
      getRegistration: vi.fn().mockResolvedValue({ pushManager: { getSubscription: vi.fn().mockResolvedValue({ endpoint: 'https://push.example/abc', unsubscribe }) } })
    });
    const remover = vi.fn().mockImplementation(async () => { ordem.push('servidor'); });

    await expect(cancelarPushDoAparelho(remover)).resolves.toBe(true);

    expect(remover).toHaveBeenCalledWith('https://push.example/abc');
    expect(ordem).toEqual(['servidor', 'navegador']);
  });

  it('falha ao remover no servidor não impede o cancelamento no navegador', async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true);
    mockServiceWorker({
      getRegistration: vi.fn().mockResolvedValue({ pushManager: { getSubscription: vi.fn().mockResolvedValue({ endpoint: 'https://push.example/abc', unsubscribe }) } })
    });

    await expect(cancelarPushDoAparelho(vi.fn().mockRejectedValue(new Error('401')))).resolves.toBe(true);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('não faz nada sem inscrição ou sem service worker registrado', async () => {
    mockServiceWorker({ getRegistration: vi.fn().mockResolvedValue(undefined) });
    await expect(cancelarPushDoAparelho()).resolves.toBe(false);
    mockServiceWorker({
      getRegistration: vi.fn().mockResolvedValue({ pushManager: { getSubscription: vi.fn().mockResolvedValue(null) } })
    });
    await expect(cancelarPushDoAparelho()).resolves.toBe(false);
  });

  it('nunca lança: falha vira false', async () => {
    mockServiceWorker({ getRegistration: vi.fn().mockRejectedValue(new Error('boom')) });
    await expect(cancelarPushDoAparelho()).resolves.toBe(false);
  });
});
