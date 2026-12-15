import { loteApi } from '../services/http/lote-api';
import { notify, notifyWithAction } from '../store/notification-store';

/** Tempo em que o aviso "Desfazer" fica na tela (o servidor aceita por até 60 s). */
export const DESFAZER_JANELA_MS = 10_000;

/**
 * Mostra o aviso de sucesso com o botão "Desfazer" quando a API devolveu uma operação desfazível.
 * `aoDesfazer` recebe a chance de recarregar as consultas afetadas.
 */
export function avisarComDesfazer(titulo: string, operacaoId: string | null | undefined, aoDesfazer?: () => void, descricao?: string) {
  if (!operacaoId) {
    notify('success', titulo, descricao);
    return;
  }
  notifyWithAction(
    'success',
    titulo,
    {
      label: 'Desfazer',
      onClick: () => {
        loteApi
          .desfazer(operacaoId)
          .then((resultado) => {
            notify('info', 'Operação desfeita', resultado.mensagem);
            aoDesfazer?.();
          })
          .catch((error: unknown) => {
            notify('error', 'Não foi possível desfazer', error instanceof Error ? error.message : undefined);
          });
      }
    },
    { description: descricao, durationMs: DESFAZER_JANELA_MS }
  );
}
