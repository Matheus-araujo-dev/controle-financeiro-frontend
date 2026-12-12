/**
 * O agente pede um "sim" antes de gravar (ferramentas de escrita devolvem "aguardando_confirmacao"
 * com resumo e código cf-…). Reconhece esse pedido na última resposta para oferecer atalhos.
 */
const PEDIDO_CONFIRMACAO = /\bcf-[0-9a-f]{6,}\b|\bconfirm[a-zçã]*\b[^?]*\?|\b(posso|devo|quer que eu|deseja que eu)\b[^?]*\b(lan[cç]ar|registrar|gravar|salvar|criar|cadastrar|liquidar|excluir|prosseguir|seguir)\b[^?]*\?/i;

export function pedeConfirmacao(texto: string | undefined): boolean {
  return !!texto && PEDIDO_CONFIRMACAO.test(texto);
}
