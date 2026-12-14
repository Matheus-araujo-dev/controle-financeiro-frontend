import { cancelarPushDoAparelho } from './push-cleanup';

/** Preferências do aparelho que não dizem nada sobre a pessoa e podem ficar. */
const CHAVES_MANTIDAS = new Set(['theme-preference']);

/**
 * Apaga tudo o que o app guardou neste navegador: sessão persistida, filtros e visões salvas,
 * rascunhos (lançamento rápido, revisão de fatura), histórico do chat, marcas de onboarding e a
 * inscrição de push. Usado depois de excluir a conta ou o espaço, quando nada disso deve restar —
 * diferente do logout comum, que mantém preferências para o próximo login. Nunca lança.
 */
export async function limparDadosLocaisDoApp(): Promise<void> {
  await cancelarPushDoAparelho();
  try {
    window.sessionStorage.clear();
  } catch { /* storage indisponível */ }
  try {
    Object.keys(window.localStorage)
      .filter((chave) => !CHAVES_MANTIDAS.has(chave))
      .forEach((chave) => window.localStorage.removeItem(chave));
  } catch { /* storage indisponível */ }
}
