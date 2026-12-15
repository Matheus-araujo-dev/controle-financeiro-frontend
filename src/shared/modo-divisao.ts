import type { ModoDivisaoConta, ParticipanteContaPayload } from '../types/financeiro';
import { splitCurrencyEvenly } from './currency';

/** Escolha da tela: vazio enquanto o usuário não decidiu (não há padrão). */
export type ModoDivisaoEscolha = ModoDivisaoConta | '';

export const MENSAGEM_MODO_DIVISAO_OBRIGATORIO =
  'Escolha se será 1 conta para cada pessoa ou 1 conta com todos (conta única).';

/** Com 2+ responsáveis o usuário precisa escolher o modo de divisão. */
export function precisaEscolherModoDivisao(quantidadeResponsaveis: number): boolean {
  return quantidadeResponsaveis >= 2;
}

/** True quando a escolha obrigatória ainda está pendente. */
export function modoDivisaoPendente(quantidadeResponsaveis: number, modo: ModoDivisaoEscolha | null | undefined): boolean {
  return precisaEscolherModoDivisao(quantidadeResponsaveis) && !modo;
}

/**
 * Campos de divisão do request de criação: lista completa (principal primeiro), valores quando
 * cobrem todos e o modo escolhido. Com menos de 2 pessoas não envia nada.
 */
export function buildDivisaoPayload(
  ids: string[],
  valores: number[],
  modo: ModoDivisaoEscolha | null | undefined
): { pagadoresAdicionaisIds?: string[]; valoresPorPagador?: number[]; modoDivisao?: ModoDivisaoConta } {
  const todos = ids.filter(Boolean);
  if (todos.length < 2) return {};
  return {
    pagadoresAdicionaisIds: todos,
    ...(valores.length === todos.length && { valoresPorPagador: valores }),
    ...(modo ? { modoDivisao: modo } : {})
  };
}

/** Cotas da atualização de conta única; sem valores digitados, a mesma divisão igual mostrada na tela. */
export function buildParticipantesPayload(ids: string[], valores: number[], valorLiquido: number): ParticipanteContaPayload[] {
  const todos = ids.filter(Boolean);
  if (todos.length < 2) return [];
  const cotas = valores.length === todos.length ? valores : splitCurrencyEvenly(valorLiquido, todos.length);
  return todos.map((pessoaId, i) => ({ pessoaId, valor: cotas[i] ?? 0 }));
}

/**
 * Coloca `principalId` na frente mantendo a ordem dos demais; os valores acompanham cada pessoa.
 * Devolve as listas inalteradas se o id não estiver entre os selecionados.
 */
export function definirPrincipal(ids: string[], valores: number[], principalId: string): { ids: string[]; valores: number[] } {
  const index = ids.indexOf(principalId);
  if (index <= 0) return { ids, valores };
  const novosIds = [principalId, ...ids.filter((_, i) => i !== index)];
  const novosValores =
    valores.length === ids.length ? [valores[index], ...valores.filter((_, i) => i !== index)] : valores;
  return { ids: novosIds, valores: novosValores };
}
