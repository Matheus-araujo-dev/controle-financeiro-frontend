import { notify, useNotificationStore } from './notification-store';

describe('notification-store', () => {
  afterEach(() => {
    useNotificationStore.getState().clear();
  });

  it('pushes, shifts and clears notifications', () => {
    useNotificationStore.getState().push({
      level: 'success',
      title: 'Salvo',
      description: 'Operacao concluida.'
    });
    notify('error', 'Falha', 'Tente novamente.');

    expect(useNotificationStore.getState().queue).toHaveLength(2);
    expect(useNotificationStore.getState().queue[0]).toMatchObject({
      level: 'success',
      title: 'Salvo',
      description: 'Operacao concluida.'
    });

    useNotificationStore.getState().shift();
    expect(useNotificationStore.getState().queue).toHaveLength(1);

    useNotificationStore.getState().clear();
    expect(useNotificationStore.getState().queue).toEqual([]);
  });


  it('deduplica notificacoes identicas', () => {
    notify('error', 'Falha', 'Detalhes');
    notify('error', 'Falha', 'Detalhes');

    expect(useNotificationStore.getState().queue).toHaveLength(1);
  });
});

describe('notify — deduplicação por janela de tempo (R2-FE-07)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useNotificationStore.getState().clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    useNotificationStore.getState().clear();
  });

  it('ignora a mesma notificação repetida em ticks diferentes, mesmo depois de exibida', () => {
    notify('error', 'Falha na comunicação com a API', 'Network Error');
    // O centro de notificações já tirou o item da fila (exibiu e descartou).
    useNotificationStore.getState().shift();
    vi.advanceTimersByTime(1200);
    notify('error', 'Falha na comunicação com a API', 'Network Error');
    expect(useNotificationStore.getState().queue).toHaveLength(0);
  });

  it('volta a notificar depois da janela', () => {
    notify('error', 'Falha na comunicação com a API');
    useNotificationStore.getState().shift();
    vi.advanceTimersByTime(5100);
    notify('error', 'Falha na comunicação com a API');
    expect(useNotificationStore.getState().queue).toHaveLength(1);
  });

  it('notificações diferentes passam, e a fila tem teto', () => {
    for (let index = 0; index < 12; index += 1) notify('info', `Aviso ${index}`);
    const queue = useNotificationStore.getState().queue;
    expect(queue.length).toBeLessThanOrEqual(4);
    expect(queue.at(-1)?.title).toBe('Aviso 11');
  });

  it('dismiss remove só o item indicado', () => {
    notify('info', 'A');
    notify('info', 'B');
    const [first] = useNotificationStore.getState().queue;
    useNotificationStore.getState().dismiss(first.id);
    expect(useNotificationStore.getState().queue.map((item) => item.title)).toEqual(['B']);
  });
});
