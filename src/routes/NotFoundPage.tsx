import { Button } from '../components/ui/Button';

/** 404 no padrão visual do app (UX-W-17/UX-W-28): ícone Material e tokens, sem o `Result` claro do antd. */
export function NotFoundPage() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <span aria-hidden="true" className="material-symbols-outlined text-6xl text-on-surface-variant">link_off</span>
      <h1 className="font-headline text-2xl font-bold text-on-surface">Página não encontrada</h1>
      <p className="max-w-md text-sm text-on-surface-variant">O endereço acessado não existe ou foi movido.</p>
      {/* Um único elemento interativo: link com aparência de botão (CC-05). */}
      <Button to="/dashboard">Voltar ao início</Button>
    </div>
  );
}
