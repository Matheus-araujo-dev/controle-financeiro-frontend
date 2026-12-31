import { useId, useMemo, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore, useAuthMode, useCurrentUser } from '../store/auth-store';
import { buildGoogleOAuthUrl, GOOGLE_REDIRECT_FROM_KEY } from '../services/auth/google-oauth';
import { Button } from '../components/ui/Button';
import { formFieldClass, formLabelClass } from '../components/forms/FormPrimitives';

/** Aviso em bloco da tela de login (configuração ausente, modo JWT). */
function Notice({ tone, title, children }: { tone: 'error' | 'warning'; title: string; children: string }) {
  const color = tone === 'error' ? 'border-error/40 bg-error/10 text-error' : 'border-warning/40 bg-warning/10 text-warning';
  return (
    <div role="alert" className={`w-full rounded-xl border px-4 py-3 ${color}`}>
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-0.5 text-sm text-on-surface-variant">{children}</p>
    </div>
  );
}

/** Só aceita caminho interno; qualquer outra coisa vira o dashboard (sem redirecionamento aberto). */
function safeInternalPath(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  return value === '/login' || value.startsWith('/login?') ? '/dashboard' : value;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const mode = useAuthMode();
  const signIn = useAuthStore((state) => state.signIn);
  const token = useAuthStore((state) => state.token);
  const currentUser = useCurrentUser();
  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const userIdField = useId();
  const displayNameField = useId();

  const [userId, setUserId] = useState(currentUser?.userId ?? '');
  const [displayName, setDisplayName] = useState(currentUser?.displayName ?? '');
  const [submitted, setSubmitted] = useState(false);

  const from = useMemo(() => safeInternalPath((location.state as { from?: string } | null)?.from), [location.state]);

  const googleEnabled = mode === 'google';

  // Sessão já confirmada pelo backend: não faz sentido oferecer "Entrar" de novo (R2-FE-22).
  if ((mode === 'google' || mode === 'jwt') && token) {
    return <Navigate to={from} replace />;
  }

  const handleGoogleLogin = () => {
    if (!googleClientId) return;
    sessionStorage.setItem(GOOGLE_REDIRECT_FROM_KEY, from);
    window.location.href = buildGoogleOAuthUrl(googleClientId);
  };

  const userIdError = submitted && !userId.trim() ? 'Informe o usuário técnico.' : undefined;
  const displayNameError = submitted && !displayName.trim() ? 'Informe o nome de exibição.' : undefined;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!userId.trim() || !displayName.trim()) return;
    signIn({ userId: userId.trim(), displayName: displayName.trim() });
    navigate(from, { replace: true });
  };

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-surface p-6">
      {/* Glow de fundo */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-[600px] w-[600px] rounded-full bg-primary/5 blur-[120px]" />
      </div>

      <main className="relative z-10 w-full max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="mb-8 text-center">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.25em] text-primary">
            Controle Financeiro
          </p>
          <h1 className="mb-3 font-headline text-4xl font-extrabold tracking-tight text-on-surface">
            Bem-vindo{' '}
            <span className="text-primary" style={{ textShadow: '0 0 30px rgba(232,185,35,0.4)' }}>
              de volta
            </span>
          </h1>
          <p className="text-sm text-on-surface-variant">
            {googleEnabled
              ? 'Entre com sua conta Google para acessar as finanças da família.'
              : 'Ambiente local — informe o usuário para assumir nesta sessão.'}
          </p>
        </div>

        <div className="space-y-6 rounded-3xl border border-on-surface/5 bg-surface-container-low p-8">
          {googleEnabled ? (
            <div className="flex flex-col items-center gap-4">
              {!googleClientId ? (
                <Notice tone="error" title="Google Client ID não configurado">
                  Defina VITE_GOOGLE_CLIENT_ID no ambiente do frontend.
                </Notice>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="flex h-14 w-full cursor-pointer select-none items-center justify-center gap-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-700 shadow-sm transition-all hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98] active:bg-neutral-100"
                >
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Entrar com Google
                </button>
              )}
            </div>
          ) : (
            <>
              {mode === 'jwt' ? (
                <Notice tone="warning" title="Modo JWT ativo">
                  Use o modo development para autenticar localmente.
                </Notice>
              ) : null}

              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor={userIdField} className={formLabelClass}>Usuário técnico</label>
                  <input
                    id={userIdField}
                    className={formFieldClass}
                    autoComplete="username"
                    placeholder="usuario"
                    value={userId}
                    onChange={(event) => setUserId(event.target.value)}
                    aria-invalid={userIdError ? true : undefined}
                    aria-describedby={userIdError ? `${userIdField}-erro` : undefined}
                  />
                  {userIdError ? <p id={`${userIdField}-erro`} role="alert" className="text-xs font-medium text-error">{userIdError}</p> : null}
                </div>

                <div className="space-y-2">
                  <label htmlFor={displayNameField} className={formLabelClass}>Nome de exibição</label>
                  <input
                    id={displayNameField}
                    className={formFieldClass}
                    autoComplete="name"
                    placeholder="Nome"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    aria-invalid={displayNameError ? true : undefined}
                    aria-describedby={displayNameError ? `${displayNameField}-erro` : undefined}
                  />
                  {displayNameError ? <p id={`${displayNameField}-erro`} role="alert" className="text-xs font-medium text-error">{displayNameError}</p> : null}
                </div>

                <Button type="submit" size="lg" className="w-full">
                  Entrar
                </Button>
              </form>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-on-surface-variant">
          Controle Financeiro Familiar — dados seguros e privados
        </p>
      </main>
    </div>
  );
}
