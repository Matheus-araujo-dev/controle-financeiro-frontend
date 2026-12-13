import { apiClient } from './api-client';
import type * as Api from '../../types/generated/api';
import type { ApiContract } from '../../types/api-contract';

/** API-08/API-13: derivados do contrato gerado (o nome vem em `nome`, não `nomePessoa`). */
export type ContaRecenteResumo = Omit<ApiContract<Api.PessoaContaResumoResponse, 'direcao'>, 'tipo' | 'direcao'> & {
  /** Origem da conta (a pagar ou a receber do espaço). */
  tipo: 'ContaPagar' | 'ContaReceber';
  /** Do ponto de vista da pessoa: `APagar` quando ela é a pagadora, `AReceber` quando é a recebedora. */
  direcao: 'APagar' | 'AReceber' | null;
};

export type ResumoDirecaoPessoa = ApiContract<Api.PessoaResumoDirecaoResponse>;

/**
 * API-13: `aPagar` (o que a pessoa deve) e `aReceber` (o que ela tem a receber) somam as duas
 * direções, contas a pagar e a receber. Os `totalAPagar*`/`totalAReceber*` seguem a visão antiga
 * (uma direção só) e não são mais exibidos.
 */
export type ResumoFinanceiroPessoa = Omit<ApiContract<Api.PessoaResumoFinanceiroResponse>, 'contasRecentes' | 'aPagar' | 'aReceber'> & {
  contasRecentes: ContaRecenteResumo[];
  aPagar: ResumoDirecaoPessoa;
  aReceber: ResumoDirecaoPessoa;
};

export const pessoasApi = {
  obterResumoFinanceiro: async (id: string) => {
    const response = await apiClient.get<ResumoFinanceiroPessoa>(`/pessoas/${id}/resumo-financeiro`);
    return response.data;
  }
};
