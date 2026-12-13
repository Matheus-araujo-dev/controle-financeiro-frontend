import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { aceitarConvite, obterConvite, selecionarWorkspace, type ConviteDetalhePublicoResponse } from './familia-api';
import { useAuthStore, useIsAuthenticated } from '../../store/auth-store';
import { getApiErrorMessage } from '../../services/http/api-error';
import { reloadInto, setFlashMessage } from '../../layouts/workspace-switch';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/data/StatusBadge';

const TOKEN_AUSENTE = 'O link do convite está incompleto. Peça a quem convidou para enviar o link de novo.';

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-md rounded-card border border-on-surface/8 bg-surface-container-low p-6 shadow-xl sm:p-8">{children}</div>
    </main>
  );
}

function Aviso({ tone, title, children }: { tone: 'error' | 'warning' | 'info'; title: string; children?: ReactNode }) {
  const color = tone === 'error' ? 'border-error/30 bg-error/10 text-error' : tone === 'warning' ? 'border-warning/30 bg-warning/10 text-warning' : 'border-info/30 bg-info/10 text-info';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-control border p-4 ${color}`}>
      <p className="m-0 text-sm font-bold">{title}</p>
      {children ? <div className="mt-1 text-sm text-on-surface-variant">{children}</div> : null}
    </div>
  );
}

/**
 * Aceite de convite por link (UX-W-29/UX-W-17). Após aceitar, seleciona o novo espaço e
 * entra nele com a sessão já ativa — antes mandava "fazer login novamente" estando logado.
 */
export function AceitarConvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const isAuthenticated = useIsAuthenticated();

  const [convite, setConvite] = useState<ConviteDetalhePublicoResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [aceitando, setAceitando] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : TOKEN_AUSENTE);
  const [aceitoSemTroca, setAceitoSemTroca] = useState(false);

  useEffect(() => {
    if (!token) return;
    obterConvite(token)
      .then(setConvite)
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [token]);

  const handleAceitar = useCallback(async () => {
    if (!token) return;
    setAceitando(true);
    setError(null);
    let familia;
    try {
      familia = await aceitarConvite(token);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setAceitando(false);
      return;
    }
    const nome = familia.nome ?? convite?.nomeFamilia ?? 'um novo espaço';
    try {
      const response = await selecionarWorkspace(familia.id);
      useAuthStore.getState().applyTokenResponse(response.sessao);
      setFlashMessage(`Você agora faz parte de ${nome}`);
      reloadInto('/dashboard');
    } catch {
      setAceitoSemTroca(true);
      setAceitando(false);
    }
  }, [convite?.nomeFamilia, token]);

  if (loading) {
    return (
      <Shell>
        <div role="status" className="flex items-center justify-center gap-3 py-6 text-sm text-on-surface-variant">
          <span aria-hidden="true" className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-r-transparent motion-reduce:animate-none" />
          Carregando convite…
        </div>
      </Shell>
    );
  }

  if (aceitoSemTroca) {
    return (
      <Shell>
        <div className="space-y-4 text-center">
          <span aria-hidden="true" className="material-symbols-outlined text-5xl text-primary">check_circle</span>
          <h1 className="m-0 font-headline text-xl font-bold text-on-surface">Você agora faz parte de {convite?.nomeFamilia ?? 'um novo espaço'}!</h1>
          <p className="m-0 text-sm text-on-surface-variant">Use o menu da conta para entrar no espaço quando quiser.</p>
          <Button onClick={() => reloadInto('/dashboard')}>Ir para o início</Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="space-y-5">
        <div>
          <p className="m-0 text-eyebrow font-bold uppercase tracking-widest text-on-surface-variant">Convite para espaço</p>
          <h1 className="mb-2 mt-2 font-headline text-2xl font-bold text-on-surface">
            {convite ? `Junte-se a ${convite.nomeFamilia}` : 'Convite'}
          </h1>
          {convite ? (
            <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-on-surface-variant">
              Convite para <strong className="text-on-surface">{convite.emailConvidado}</strong> como
              <StatusBadge tone="success" label={convite.papel} />
            </p>
          ) : null}
        </div>

        {error ? <Aviso tone="error" title="Convite indisponível">{error}</Aviso> : null}

        {convite && !convite.valido ? <Aviso tone="warning" title="Este convite expirou ou já foi utilizado." /> : null}

        {convite?.valido ? (
          isAuthenticated ? (
            <Button size="lg" className="w-full" loading={aceitando} onClick={() => void handleAceitar()}>
              Aceitar convite
            </Button>
          ) : (
            <div className="space-y-3">
              <Aviso tone="info" title="Entre primeiro">
                Faça login com a sua conta Google e abra este link novamente para aceitar o convite.
              </Aviso>
              <Button size="lg" className="w-full" onClick={() => navigate('/login', { state: { from: `/convite/${token}` } })}>
                Fazer login
              </Button>
            </div>
          )
        ) : null}
      </div>
    </Shell>
  );
}
