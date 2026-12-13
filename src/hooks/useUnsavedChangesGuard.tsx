import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
  const [touched, setTouched] = useState(false);
  const active = dirty && touched;
  const activeRef = useRef(active);
  const bypassRef = useRef(false);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypassRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active]);

  const navigate = useCallback(
    (to: To | number, options?: NavigateOptions) => {
      bypassRef.current = true;
      if (typeof to === 'number') return plainNavigate(to);
      return options === undefined ? plainNavigate(to) : plainNavigate(to, options);
    },
    [plainNavigate]
  ) as NavigateFunction;

  const formProps = useMemo<GuardFormProps>(() => {
    const touch = () => setTouched(true);
    return { onKeyDownCapture: touch, onPointerDownCapture: touch, onInputCapture: touch, onChangeCapture: touch };
  }, []);

  const dialog = inDataRouter ? <NavigationBlocker activeRef={activeRef} bypassRef={bypassRef} /> : null;

  return { navigate, formProps, dialog };
}
