import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type Handler = (event: Record<string, unknown>) => void;

function loadHandler() {
  const listeners: Record<string, Handler> = {};
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const clients = { matchAll: vi.fn(), openWindow: vi.fn().mockResolvedValue(undefined) };
  const self = {
    addEventListener: (name: string, handler: Handler) => { listeners[name] = handler; },
    registration: { showNotification },
    location: { origin: 'https://app.example' }
  };
  const source = readFileSync(resolve(process.cwd(), 'public/push-handler.js'), 'utf8');
  new Function('self', 'clients', source)(self, clients);
  return { listeners, showNotification, clients };
}

function dispatch(handler: Handler, extra: Record<string, unknown>) {
  let pending: Promise<unknown> = Promise.resolve();
  handler({ waitUntil: (promise: Promise<unknown>) => { pending = promise; }, ...extra });
  return pending;
}

describe('push-handler.js (R2-FE-24)', () => {
  it('só aceita caminho da própria aplicação e avisa de novo quando há tag', async () => {
    const { listeners, showNotification } = loadHandler();
    await dispatch(listeners.push, { data: { json: () => ({ title: 'T', body: 'B', url: 'https://evil.example/x', tag: 'vencimento' }) } });
    expect(showNotification).toHaveBeenCalledWith('T', expect.objectContaining({ data: { url: '/' }, tag: 'vencimento', renotify: true }));
    await dispatch(listeners.push, { data: { json: () => ({ title: 'T', url: '//evil.example' }) } });
    expect(showNotification.mock.calls[1][1]).toEqual(expect.objectContaining({ data: { url: '/' } }));
    expect(showNotification.mock.calls[1][1].tag).toBeUndefined();
    await dispatch(listeners.push, { data: { json: () => { throw new Error('texto'); }, text: () => 'corpo' } });
    expect(showNotification.mock.calls[2]).toEqual(['Alerta financeiro', expect.objectContaining({ body: 'corpo' })]);
  });

  it('foca a janela existente e navega; se a navegação falhar, abre outra', async () => {
    const { listeners, clients } = loadHandler();
    const navigate = vi.fn().mockResolvedValue(undefined);
    const janela = { focus: vi.fn(), navigate };
    janela.focus.mockResolvedValue(janela);
    clients.matchAll.mockResolvedValue([janela]);
    const notification = { close: vi.fn(), data: { url: '/contas-pagar?status=VENCIDA' } };
    await dispatch(listeners.notificationclick, { notification });
    expect(notification.close).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/contas-pagar?status=VENCIDA');
    expect(clients.openWindow).not.toHaveBeenCalled();

    navigate.mockRejectedValueOnce(new Error('janela não controlada'));
    await dispatch(listeners.notificationclick, { notification });
    expect(clients.openWindow).toHaveBeenCalledWith('/contas-pagar?status=VENCIDA');
  });

  it('sem janela aberta, abre o destino', async () => {
    const { listeners, clients } = loadHandler();
    clients.matchAll.mockResolvedValue([]);
    await dispatch(listeners.notificationclick, { notification: { close: vi.fn(), data: {} } });
    expect(clients.openWindow).toHaveBeenCalledWith('/');
  });
});
