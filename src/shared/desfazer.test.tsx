import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotificationCenter } from '../components/feedback/NotificationCenter';
import { useNotificationStore } from '../store/notification-store';
import { avisarComDesfazer, DESFAZER_JANELA_MS } from './desfazer';
import { loteApi } from '../services/http/lote-api';

describe('avisarComDesfazer', () => {
  beforeEach(() => useNotificationStore.getState().clear());

  it('mostra o aviso com "Desfazer" por 10 segundos e desfaz a operação', async () => {
    const desfazer = vi.spyOn(loteApi, 'desfazer').mockResolvedValue({ operacaoId: 'op-1', revertidos: 2, mensagem: 'Operação desfeita (2 registros).' });
    const aoDesfazer = vi.fn();
    render(<NotificationCenter />);

    avisarComDesfazer('2 pessoas movidas para a lixeira.', 'op-1', aoDesfazer);
    expect(DESFAZER_JANELA_MS).toBe(10_000);
    expect(useNotificationStore.getState().queue[0].durationMs).toBe(10_000);

    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(aoDesfazer).toHaveBeenCalled());
    expect(desfazer).toHaveBeenCalledWith('op-1');
    expect(useNotificationStore.getState().queue.some((n) => n.title === 'Operação desfeita')).toBe(true);
  });

  it('sem operação, mostra só o aviso de sucesso', () => {
    avisarComDesfazer('Salvo.', null);
    const [aviso] = useNotificationStore.getState().queue;
    expect(aviso.title).toBe('Salvo.');
    expect(aviso.action).toBeUndefined();
  });
});
