import { Button } from '../components/ui/Button';

/** 403 no padrão visual do app (UX-W-17/UX-W-28), como a 404: ícone Material, tokens e um único botão. */
export function AccessDeniedPage() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <span aria-hidden="true" className="material-symbols-outlined text-6xl text-on-surface-variant">lock</span>
      <h1 className="font-headline text-2xl font-bold text-on-surface">Acesso negado</h1>
      <p className="max-w-md text-sm text-on-surface-variant">
        Seu papel neste espaço não permite acessar esta tela. Peça acesso a um administrador do espaço ou troque de espaço.
      </p>
      <Button to="/dashboard">Voltar ao início</Button>
    </div>
  );
}
