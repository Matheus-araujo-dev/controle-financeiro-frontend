import { apiClient } from './api-client';
import type * as Api from '../../types/generated/api';
import type { ApiContract } from '../../types/api-contract';

/** API-08/API-13: derivados do contrato gerado (o nome vem em `nome`, não `nomePessoa`). */
export type ContaRecenteResumo = Omit<ApiContract<Api.PessoaContaResumoResponse>, 'tipo'> & {
  /** `ContaPagar` quando a pessoa é recebedora; `ContaReceber` quando é pagadora. */
  tipo: 'ContaPagar' | 'ContaReceber';
};

export type ResumoFinanceiroPessoa = Omit<ApiContract<Api.PessoaResumoFinanceiroResponse>, 'contasRecentes'> & {
  contasRecentes: ContaRecenteResumo[];
};

export const pessoasApi = {
  obterResumoFinanceiro: async (id: string) => {
    const response = await apiClient.get<ResumoFinanceiroPessoa>(`/pessoas/${id}/resumo-financeiro`);
    return response.data;
  }
};
