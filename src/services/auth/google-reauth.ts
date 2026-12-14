import { buildGoogleOAuthUrl, decodeJwtPayload } from './google-oauth';

/**
 * Reautenticação pelo Google para ações irreversíveis (excluir conta ou espaço).
 *
 * O backend exige um id_token da mesma conta emitido há no máximo 10 minutos. O login do app é por
 * redirecionamento, então o pedido sai da tela, passa pelo Google e volta por `/auth/callback`:
 *
 * 1. `iniciarReautenticacao` guarda a intenção (qual ação e o texto digitado) em `sessionStorage`
 *    e redireciona, com `state` e `nonce` como no login (SEG-03).
 * 2. `AuthCallbackPage` vê a intenção pendente, valida o retorno e chama `concluirReautenticacao`
 *    em vez de abrir uma sessão nova.
 * 3. O id_token fica só em memória (nunca em storage) até a tela de privacidade consumi-lo com
 *    `consumirReautenticacao` e pedir a confirmação final.
 */
export type AcaoReautenticada = 'excluir-conta' | 'excluir-familia';

export type IntencaoReautenticacao = {
  acao: AcaoReautenticada;
  /** Texto de confirmação já digitado (e-mail da conta ou nome do espaço). */
  confirmacao: string;
  /** Conta que pediu: o retorno só vale para ela. */
  userId: string;
  /** Espaço ativo no pedido (a exclusão de espaço vale para ele). */
  workspaceId?: string | null;
};

export type ReautenticacaoConcluida = IntencaoReautenticacao & {
  idToken: string;
  /** E-mail dentro do id_token, para avisar quando a pessoa confirmou com outra conta. */
  email: string | null;
  obtidoEm: number;
};

export const REAUTH_INTENT_KEY = 'privacidade_reauth';
export const REAUTH_RETURN_PATH = '/privacidade';
/** Margem sobre os 10 minutos do servidor: depois disso é melhor pedir o Google de novo. */
export const REAUTH_VALIDADE_MS = 9 * 60_000;

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

let concluida: ReautenticacaoConcluida | null = null;

export function iniciarReautenticacao(
  intencao: IntencaoReautenticacao,
  googleClientId: string,
  loginHint?: string,
  redirect: (url: string) => void = (url) => { window.location.href = url; },
  storage: StorageLike = sessionStorage
): void {
  storage.setItem(REAUTH_INTENT_KEY, JSON.stringify(intencao));
  redirect(buildGoogleOAuthUrl(googleClientId, window.location.origin, storage, { loginHint, prompt: 'select_account' }));
}

/** Lê e apaga a intenção pendente (uso único). */
export function lerIntencaoPendente(storage: StorageLike = sessionStorage): IntencaoReautenticacao | null {
  const raw = storage.getItem(REAUTH_INTENT_KEY);
  if (!raw) return null;
  storage.removeItem(REAUTH_INTENT_KEY);
  try {
    const parsed = JSON.parse(raw) as Partial<IntencaoReautenticacao>;
    if ((parsed.acao === 'excluir-conta' || parsed.acao === 'excluir-familia') && typeof parsed.confirmacao === 'string' && typeof parsed.userId === 'string') {
      return { acao: parsed.acao, confirmacao: parsed.confirmacao, userId: parsed.userId, workspaceId: parsed.workspaceId ?? null };
    }
  } catch { /* intenção corrompida: ignora */ }
  return null;
}

export function concluirReautenticacao(intencao: IntencaoReautenticacao, idToken: string, agora: number = Date.now()): void {
  const email = decodeJwtPayload(idToken)?.email;
  concluida = { ...intencao, idToken, email: typeof email === 'string' ? email : null, obtidoEm: agora };
}

/** Lê a reautenticação concluída sem apagá-la; nulo se não houver ou se já passou da validade. */
export function obterReautenticacao(agora: number = Date.now()): ReautenticacaoConcluida | null {
  if (!concluida || agora - concluida.obtidoEm > REAUTH_VALIDADE_MS) return null;
  return concluida;
}

/** Entrega a reautenticação concluída uma única vez; nulo se não houver ou se já passou da validade. */
export function consumirReautenticacao(agora: number = Date.now()): ReautenticacaoConcluida | null {
  const atual = concluida;
  concluida = null;
  if (!atual || agora - atual.obtidoEm > REAUTH_VALIDADE_MS) return null;
  return atual;
}

export function descartarReautenticacao(): void {
  concluida = null;
}
