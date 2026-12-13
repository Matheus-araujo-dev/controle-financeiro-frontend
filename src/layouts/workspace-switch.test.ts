import { setFlashMessage, showPendingFlashMessage } from './workspace-switch';
import { useNotificationStore } from '../store/notification-store';

describe('mensagem após recarregar (UX-W-13)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    useNotificationStore.getState().clear();
  });

  it('mostra a confirmação guardada antes do reload uma única vez', () => {
    setFlashMessage('Espaço ativo atualizado');
    showPendingFlashMessage();
    showPendingFlashMessage();
    const queue = useNotificationStore.getState().queue;
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ level: 'success', title: 'Espaço ativo atualizado' });
  });

  it('não faz nada sem mensagem pendente', () => {
    showPendingFlashMessage();
    expect(useNotificationStore.getState().queue).toHaveLength(0);
  });
});
