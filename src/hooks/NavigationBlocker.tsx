import type { RefObject } from 'react';
import { useBlocker } from 'react-router-dom';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog';

/** Diálogo "Sair sem salvar?" do `useUnsavedChangesGuard`; só funciona dentro de um data router. */
export function NavigationBlocker({ activeRef, bypassRef }: { activeRef: RefObject<boolean>; bypassRef: RefObject<boolean> }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    const bypass = bypassRef.current;
    bypassRef.current = false;
    if (bypass || !activeRef.current) return false;
    // Trocar só a query string (filtros, abas) não sai do formulário.
    return currentLocation.pathname !== nextLocation.pathname;
  });

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      eyebrow="Alterações não salvas"
      icon="warning"
      title="Sair sem salvar?"
      body="O que você preencheu nesta tela será perdido."
      confirmLabel="Sair sem salvar"
      cancelLabel="Continuar editando"
      confirmVariant="danger"
      onClose={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
    />
  );
}
