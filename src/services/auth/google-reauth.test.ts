import {
  REAUTH_INTENT_KEY,
  REAUTH_VALIDADE_MS,
  concluirReautenticacao,
  consumirReautenticacao,
  descartarReautenticacao,
  iniciarReautenticacao,
  lerIntencaoPendente
} from './google-reauth';
import { GOOGLE_NONCE_KEY, GOOGLE_STATE_KEY } from './google-oauth';

function base64Url(value: string) {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const intencao = { acao: 'excluir-conta' as const, confirmacao: 'eu@x.com', userId: 'u1', workspaceId: 'w1' };

describe('google-reauth', () => {
  afterEach(() => {
    sessionStorage.clear();
    descartarReautenticacao();
  });

  it('guarda a intenção e redireciona ao Google pedindo a escolha da conta, com state e nonce', () => {
    const redirect = vi.fn();
    iniciarReautenticacao(intencao, 'client-id', 'eu@x.com', redirect);

    const url = new URL(redirect.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('prompt')).toBe('select_account');
    expect(url.searchParams.get('login_hint')).toBe('eu@x.com');
    expect(url.searchParams.get('state')).toBe(sessionStorage.getItem(GOOGLE_STATE_KEY));
    expect(url.searchParams.get('nonce')).toBe(sessionStorage.getItem(GOOGLE_NONCE_KEY));
    expect(JSON.parse(sessionStorage.getItem(REAUTH_INTENT_KEY)!)).toEqual(intencao);
  });

  it('a intenção pendente é de uso único e ignora conteúdo inválido', () => {
    sessionStorage.setItem(REAUTH_INTENT_KEY, JSON.stringify(intencao));
    expect(lerIntencaoPendente()).toEqual(intencao);
    expect(lerIntencaoPendente()).toBeNull();

    sessionStorage.setItem(REAUTH_INTENT_KEY, '{"acao":"outra"}');
    expect(lerIntencaoPendente()).toBeNull();
    sessionStorage.setItem(REAUTH_INTENT_KEY, 'não é json');
    expect(lerIntencaoPendente()).toBeNull();
    expect(sessionStorage.getItem(REAUTH_INTENT_KEY)).toBeNull();
  });

  it('entrega o id_token uma única vez, com o e-mail do token', () => {
    const idToken = `${base64Url('{}')}.${base64Url(JSON.stringify({ email: 'eu@x.com' }))}.sig`;
    concluirReautenticacao(intencao, idToken, 1_000);

    expect(consumirReautenticacao(2_000)).toEqual({ ...intencao, idToken, email: 'eu@x.com', obtidoEm: 1_000 });
    expect(consumirReautenticacao(2_000)).toBeNull();
  });

  it('descarta a reautenticação vencida', () => {
    concluirReautenticacao(intencao, 'a.b.c', 0);
    expect(consumirReautenticacao(REAUTH_VALIDADE_MS + 1)).toBeNull();
  });
});
