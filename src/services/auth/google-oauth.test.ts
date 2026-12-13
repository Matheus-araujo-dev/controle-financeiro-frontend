import { buildGoogleOAuthUrl, decodeJwtPayload, GOOGLE_NONCE_KEY, GOOGLE_REDIRECT_FROM_KEY, GOOGLE_STATE_KEY, readGoogleCallback } from './google-oauth';

function base64Url(value: string) {
  const bytes = new TextEncoder().encode(value);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fakeIdToken(payload: Record<string, unknown>) {
  return `${base64Url('{"alg":"RS256"}')}.${base64Url(JSON.stringify(payload))}.assinatura`;
}

function startLogin() {
  const url = new URL(buildGoogleOAuthUrl('client-id', 'https://app.example.com'));
  return { nonce: url.searchParams.get('nonce')!, state: url.searchParams.get('state')!, url };
}

describe('login Google: state e nonce (SEG-03)', () => {
  afterEach(() => sessionStorage.clear());

  it('envia nonce e state aleatórios e guarda os dois na sessão da aba', () => {
    const { nonce, state, url } = startLogin();
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.example.com/auth/callback');
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    expect(state).not.toBe(nonce);
    expect(sessionStorage.getItem(GOOGLE_NONCE_KEY)).toBe(nonce);
    expect(sessionStorage.getItem(GOOGLE_STATE_KEY)).toBe(state);
  });

  it('aceita o id_token quando state e nonce conferem e consome os valores guardados', () => {
    const { nonce, state } = startLogin();
    sessionStorage.setItem(GOOGLE_REDIRECT_FROM_KEY, '/contas-pagar');
    const idToken = fakeIdToken({ nonce, sub: '1', name: 'José' });

    expect(readGoogleCallback(`#id_token=${idToken}&state=${state}`)).toEqual({ ok: true, idToken, nonce, from: '/contas-pagar' });
    expect(sessionStorage.getItem(GOOGLE_NONCE_KEY)).toBeNull();
    expect(sessionStorage.getItem(GOOGLE_STATE_KEY)).toBeNull();
    // A mesma resposta não é aceita duas vezes.
    expect(readGoogleCallback(`#id_token=${idToken}&state=${state}`).ok).toBe(false);
  });

  it('recusa resposta sem login iniciado nesta aba (login CSRF)', () => {
    const idToken = fakeIdToken({ nonce: 'qualquer' });
    expect(readGoogleCallback(`#id_token=${idToken}&state=qualquer`)).toMatchObject({ ok: false });
  });

  it('recusa state diferente do guardado', () => {
    const { nonce } = startLogin();
    expect(readGoogleCallback(`#id_token=${fakeIdToken({ nonce })}&state=outro`).ok).toBe(false);
  });

  it('recusa id_token com nonce diferente (token reaproveitado)', () => {
    const { state } = startLogin();
    expect(readGoogleCallback(`#id_token=${fakeIdToken({ nonce: 'antigo' })}&state=${state}`).ok).toBe(false);
  });

  it('recusa id_token sem nonce ou ilegível', () => {
    const { state } = startLogin();
    expect(readGoogleCallback(`#id_token=${fakeIdToken({ sub: '1' })}&state=${state}`).ok).toBe(false);
    const again = startLogin();
    expect(readGoogleCallback(`#id_token=lixo&state=${again.state}`).ok).toBe(false);
  });

  it('traduz o cancelamento do usuário e ignora destino externo', () => {
    startLogin();
    sessionStorage.setItem(GOOGLE_REDIRECT_FROM_KEY, '//evil.example.com');
    expect(readGoogleCallback('#error=access_denied')).toEqual({ ok: false, reason: 'Login cancelado.', from: '/dashboard' });
  });

  it('decodifica payload base64url com acentos', () => {
    expect(decodeJwtPayload(fakeIdToken({ name: 'João' }))).toEqual({ name: 'João' });
    expect(decodeJwtPayload('sem-pontos')).toBeNull();
  });
});
