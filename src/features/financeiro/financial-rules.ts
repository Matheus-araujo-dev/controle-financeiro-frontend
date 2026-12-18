import type { ContaDuplicadaItem } from '../../services/http/api-error';

/**
 * Conta parecida mostrada no aviso "Lançamento similar encontrado". A regra de duplicidade é do
 * backend (mesma para tela, API e MCP): a criação responde 409 CONTA_DUPLICADA com a lista, e o
 * reenvio com `criarMesmoAssim: true` cria a conta.
 */
export type DuplicateItemSummary = ContaDuplicadaItem;
