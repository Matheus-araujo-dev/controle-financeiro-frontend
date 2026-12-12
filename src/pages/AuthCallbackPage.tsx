import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spin } from 'antd';
import { loginWithGoogle } from '../services/http/auth-api';
import { getApiErrorMessage } from '../services/http/api-error';
import { readGoogleCallback } from '../services/auth/google-oauth';
import { useAuthStore } from '../store/auth-store';
import { notify } from '../store/notification-store';

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const applyTokenResponse = useAuthStore(s => s.applyTokenResponse);
  // O retorno do Google é de uso único: o StrictMode executa o efeito duas vezes em dev.
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    // Valida state/nonce (SEG-03) e consome os valores guardados no clique de login.
    const result = readGoogleCallback(window.location.hash);
    // O id_token não deve ficar no histórico nem na barra de endereço.
    window.history.replaceState(window.history.state, '', window.location.pathname);

    if (!result.ok) {
      notify('error', 'Falha no login', result.reason);
      navigate('/login', { replace: true });
      return;
    }

    loginWithGoogle(result.idToken, result.nonce)
      .then(tokens => {
        applyTokenResponse(tokens);
        navigate(result.from, { replace: true });
      })
      .catch((error: unknown) => {
        notify('error', 'Falha no login', getApiErrorMessage(error));
        navigate('/login', { replace: true });
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <Spin size="large" />
    </div>
  );
}
