import { useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { UNSAFE_DataRouterContext, useNavigate, type NavigateFunction, type NavigateOptions, type To } from 'react-router-dom';
import { NavigationBlocker } from './NavigationBlocker';

type GuardFormProps = {
  onKeyDownCapture: () => void;
  onPointerDownCapture: () => void;
  onInputCapture: () => void;
  onChangeCapture: () => void;
};

export type UnsavedChangesGuard = {
  /** `navigate` para as saídas do próprio formulário (salvar, cancelar): não pergunta nada. */
  navigate: NavigateFunction;
  /** Espalhe no contêiner do formulário: só há "alteração não salva" depois de o usuário mexer nele. */
  formProps: GuardFormProps;
  /** Diálogo de confirmação; renderize uma vez na página. */
  dialog: ReactNode;
};

/**
 * Evita perder o que foi digitado ao sair de um formulário longo (R2-FE-10): pergunta antes de
 * navegar pelo menu, pela barra inferior ou pelo "voltar", e aciona o aviso do navegador ao
 * fechar/recarregar a aba. `dirty` vem do `formState.isDirty`; como efeitos de carga também
 * marcam campos, a proteção só liga depois de uma interação do usuário no formulário.
 */
export function useUnsavedChangesGuard(dirty: boolean): UnsavedChangesGuard {
  const plainNavigate = useNavigate();
  const inDataRouter = useContext(UNSAFE_DataRouterContext) != null;
  // "Tocado" e "ativo" ficam em refs: marcar o toque não pode re-renderizar a página no meio do
  // evento de digitação (em campo controlado isso descartava a primeira tecla no navegador).
  const touchedRef = useRef(false);
  const dirtyRef = useRef(dirty);
  const activeRef = useRef(false);
  const bypassRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
    activeRef.current = dirty && touchedRef.current;
  }, [dirty]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypassRef.current || !activeRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const navigate = useCallback(
    (to: To | number, options?: NavigateOptions) => {
      bypassRef.current = true;
      if (typeof to === 'number') return plainNavigate(to);
      return options === undefined ? plainNavigate(to) : plainNavigate(to, options);
    },
    [plainNavigate]
  ) as NavigateFunction;

  const formProps = useMemo<GuardFormProps>(() => {
    const touch = () => {
      touchedRef.current = true;
      activeRef.current = dirtyRef.current;
    };
    return { onKeyDownCapture: touch, onPointerDownCapture: touch, onInputCapture: touch, onChangeCapture: touch };
  }, []);

  const dialog = inDataRouter ? <NavigationBlocker activeRef={activeRef} bypassRef={bypassRef} /> : null;

  return { navigate, formProps, dialog };
}
