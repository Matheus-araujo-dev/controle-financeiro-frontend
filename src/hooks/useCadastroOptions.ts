import { queryOptions, useQuery } from '@tanstack/react-query';
import { cadastrosApi } from '../services/http/cadastros-api';
import { loadAllPages } from '../shared/load-all-pages';

const OPTIONS_STALE_TIME = 5 * 60_000;
const OPTIONS_PAGE_SIZE = 200;

/**
 * Consultas de apoio compartilhadas (R2-FE-14): a mesma chave de cache sempre guarda a lista
 * completa de registros ativos. Antes, cada tela usava a chave com um recorte diferente
 * (1 página de 100, 200 ou 500) e quem populava o cache primeiro definia o que as outras viam.
 */
export const pessoasOptionsQuery = queryOptions({
  queryKey: ['pessoas', 'options'] as const,
  queryFn: () => loadAllPages((page) => cadastrosApi.pessoas.listar({ page, pageSize: OPTIONS_PAGE_SIZE, search: '', ativo: true })),
  staleTime: OPTIONS_STALE_TIME
});

export const contasBancariasOptionsQuery = queryOptions({
  queryKey: ['contas-bancarias', 'options'] as const,
  queryFn: () => loadAllPages((page) => cadastrosApi.contasBancarias.listar({ page, pageSize: OPTIONS_PAGE_SIZE, search: '', ativo: true })),
  staleTime: OPTIONS_STALE_TIME
});

export const usePessoasOptions = () => useQuery(pessoasOptionsQuery);
export const useContasBancariasOptions = () => useQuery(contasBancariasOptionsQuery);
