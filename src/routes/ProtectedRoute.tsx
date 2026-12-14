import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isLogoutPendente, useAuthStore, useAuthMode, useCurrentUser } from '../store/auth-store';
import { refreshSession } from '../services/http/auth-api';
import { isSessionRefreshRejected } from '../services/http/api-error';
import { Button } from '../components/ui/Button';
import { FullPageSpinner } from '../components/states/Spinner';
import type { AuthMode } from '../types/auth';

type ProtectedRouteProps = {
  children: ReactNode;
};

// Modos que exigem uma sessão verificada pelo backend (JWT emitido pela API).
// 'development'/'disabled' são apenas para máquina local e mantêm o gate local.
// Em build de produção o modo é sempre coagido para 'google' (ver auth-store).
const backendVerifiedModes = new Set<AuthMode>(['google', 'jwt']);

type VerificationStatus = 'checking' | 'ready' | 'denied' | 'unavailable';

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const location = useLocation();
  const mode = useAuthMode();
  const currentUser = useCurrentUser();
  const token = useAuthStore((state) => state.token);
  const applyTokenResponse = useAuthStore((state) => state.applyTokenResponse);
  const clearSession = useAuthStore((state) => state.clearSession);

  // Destino completo (R2-FE-22): filtros e atalhos na query string sobrevivem ao login.
  const from = `${location.pathname}${location.search}${location.hash}`;
  const requiresBackendSession = backendVerifiedModes.has(mode);

  // Nos modos de produção, o acesso depende de um token verificado pelo backend —
  // nunca do currentUser persistido no navegador (que é editável). Sem token, tentamos
  // uma renovação silenciosa via cookie HttpOnly; enquanto isso, nada protegido é renderizado.
  const [status, setStatus] = useState<VerificationStatus>(
    !requiresBackendSession || token ? 'ready' : 'checking'
  );

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!requiresBackendSession || token) {
      setStatus('ready');
      return;
    }

    // Saída não confirmada pelo servidor: o cookie pode valer, mas a pessoa pediu para sair.
    if (isLogoutPendente()) {
      setStatus('denied');
      return;
    }

    let active = true;
    setStatus('checking');

    refreshSession()
      .then((tokens) => {
        if (!active) return;
        applyTokenResponse(tokens);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        // Só encerra a sessão quando o servidor recusa a renovação; sem resposta
        // (offline, timeout, 5xx) o cookie pode continuar válido.
        if (!isSessionRefreshRejected(error)) {
          setStatus('unavailable');
          return;
        }
        clearSession();
        setStatus('denied');
      });

    return () => {
      active = false;
    };
  }, [requiresBackendSession, token, applyTokenResponse, clearSession, attempt]);

  // Modos locais (development/disabled): gate simples pelo currentUser em memória.
  if (!requiresBackendSession) {
    if (mode !== 'disabled' && !currentUser) {
      return <Navigate to="/login" replace state={{ from }} />;
    }
    return children;
  }

  // Modos de produção: enquanto a sessão não é confirmada, exibe apenas um carregador neutro.
  if (status === 'checking') {
    return <FullPageSpinner label="Carregando sua sessão…" />;
  }

  if (status === 'unavailable' && !token) {
    return (
      <div role="alert" className="min-h-screen bg-surface flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-base font-bold text-on-surface">Sem conexão com o servidor</p>
        <p className="text-sm text-on-surface-variant">Não foi possível confirmar sua sessão. Verifique a conexão e tente novamente.</p>
        <Button type="button" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</Button>
      </div>
    );
  }

  // Sem token verificado pelo backend, redireciona para o login sem renderizar telas.
  if (status === 'denied' || !token) {
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return children;
}
