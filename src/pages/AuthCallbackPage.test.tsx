import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthCallbackPage } from './AuthCallbackPage';
import { buildGoogleOAuthUrl, GOOGLE_REDIRECT_FROM_KEY } from '../services/auth/google-oauth';
import { useNotificationStore } from '../store/notification-store';
import { REAUTH_INTENT_KEY, consumirReautenticacao, descartarReautenticacao } from '../services/auth/google-reauth';

const loginWithGoogle = vi.hoisted(() => vi.fn());
vi.mock('../services/http/auth-api', () => ({ loginWithGoogle }));

function base64Url(value: string) {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function renderCallback(hash: string) {
  window.history.replaceState(null, '', `/auth/callback${hash}`);
  render(
    <MemoryRouter initialEntries={['/auth/callback']}>
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/login" element={<p>tela de login</p>} />
        <Route path="/privacidade" element={<p>privacidade</p>} />
        <Route path="/contas-pagar" element={<p>destino</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('AuthCallbackPage', () => {
  afterEach(() => {
    sessionStorage.clear();
    loginWithGoogle.mockReset();
    descartarReautenticacao();
    useNotificationStore.getState().clear();
    window.history.replaceState(null, '', '/');
  });

  it('envia o id_token ao backend quando state e nonce conferem e limpa o fragmento da URL', async () => {
    const url = new URL(buildGoogleOAuthUrl('client', 'https://app.example.com'));
    sessionStorage.setItem(GOOGLE_REDIRECT_FROM_KEY, '/contas-pagar');
    const idToken = `${base64Url('{}')}.${base64Url(JSON.stringify({ nonce: url.searchParams.get('nonce') }))}.sig`;
    loginWithGoogle.mockResolvedValue({ accessToken: 'a', usuario: { id: 'u', nome: 'U', email: 'u@x' } });

    renderCallback(`#id_token=${idToken}&state=${url.searchParams.get('state')}`);

    expect(await screen.findByText('destino')).toBeInTheDocument();
    // O nonce vai ao backend, que o compara com a claim assinada e o aceita uma única vez (SEG-03).
    expect(loginWithGoogle).toHaveBeenCalledWith(idToken, url.searchParams.get('nonce'));
    expect(window.location.hash).toBe('');
  });

  it('recusa id_token sem login iniciado nesta aba, sem chamar o backend', async () => {
    const idToken = `${base64Url('{}')}.${base64Url(JSON.stringify({ nonce: 'x' }))}.sig`;
    renderCallback(`#id_token=${idToken}&state=x`);

    expect(await screen.findByText('tela de login')).toBeInTheDocument();
    expect(loginWithGoogle).not.toHaveBeenCalled();
    await waitFor(() => expect(useNotificationStore.getState().queue[0]).toMatchObject({ level: 'error', title: 'Falha no login' }));
  });

  it('reautenticação: guarda o id_token em memória e volta para a privacidade, sem abrir sessão nova', async () => {
    const url = new URL(buildGoogleOAuthUrl('client', 'https://app.example.com'));
    const intencao = { acao: 'excluir-conta', confirmacao: 'u@x', userId: 'u', workspaceId: 'w' };
    sessionStorage.setItem(REAUTH_INTENT_KEY, JSON.stringify(intencao));
    const idToken = `${base64Url('{}')}.${base64Url(JSON.stringify({ nonce: url.searchParams.get('nonce'), email: 'u@x' }))}.sig`;

    renderCallback(`#id_token=${idToken}&state=${url.searchParams.get('state')}`);

    expect(await screen.findByText('privacidade')).toBeInTheDocument();
    expect(loginWithGoogle).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(REAUTH_INTENT_KEY)).toBeNull();
    expect(consumirReautenticacao()).toMatchObject({ ...intencao, idToken, email: 'u@x' });
  });

  it('reautenticação cancelada no Google: avisa e volta para a privacidade sem token', async () => {
    buildGoogleOAuthUrl('client', 'https://app.example.com');
    sessionStorage.setItem(REAUTH_INTENT_KEY, JSON.stringify({ acao: 'excluir-familia', confirmacao: 'Casa', userId: 'u' }));

    renderCallback('#error=access_denied');

    expect(await screen.findByText('privacidade')).toBeInTheDocument();
    expect(consumirReautenticacao()).toBeNull();
    await waitFor(() => expect(useNotificationStore.getState().queue[0]).toMatchObject({ level: 'error', title: 'Não foi possível confirmar sua identidade' }));
  });
});
