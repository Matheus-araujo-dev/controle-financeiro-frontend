import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FullPageSpinner } from '../components/states/Spinner';
import { loginWithGoogle } from '../services/http/auth-api';
import { getApiErrorMessage } from '../services/http/api-error';
import { readGoogleCallback } from '../services/auth/google-oauth';
import { REAUTH_RETURN_PATH, concluirReautenticacao, lerIntencaoPendente } from '../services/auth/google-reauth';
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

    // Retorno de uma reautenticação (excluir conta ou espaço): não abre sessão nova; o id_token
    // segue em memória para a tela de privacidade, que pede a confirmação final.
    const reauth = lerIntencaoPendente();
    if (reauth) {
      if (result.ok) concluirReautenticacao(reauth, result.idToken);
      else notify('error', 'Não foi possível confirmar sua identidade', result.reason);
      navigate(REAUTH_RETURN_PATH, { replace: true });
      return;
    }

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

  return <FullPageSpinner label="Concluindo o login…" />;
}
