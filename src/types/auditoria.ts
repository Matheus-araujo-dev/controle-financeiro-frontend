import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';
import type { AlteracaoCampo } from './financeiro';

/** Entidades com histórico (slug da rota GET /auditoria/{tipo}/{id}). */
export type TipoEntidadeAuditoria =
  | 'contas-pagar'
  | 'contas-receber'
  | 'transferencias'
  | 'pessoas'
  | 'contas-gerenciais'
  | 'recorrencias'
  | 'faturas'
  | 'cartoes'
  | 'contas-bancarias'
  | 'formas-pagamento';

export type AuditoriaEntrada = Omit<ApiContract<Api.AuditoriaEntradaResponse, 'origem' | 'regraRecorrenciaId', 'regraRecorrenciaId'>, 'alteracoes'> & {
  alteracoes: AlteracaoCampo[];
};

export type AuditoriaLista = Omit<ApiContract<Api.AuditoriaListResponse>, 'items'> & { items: AuditoriaEntrada[] };

export type AuditoriaOpcao = ApiContract<Api.AuditoriaOpcaoResponse>;
export type AuditoriaAutor = ApiContract<Api.AuditoriaAutorResponse>;
export type AuditoriaOpcoes = ApiContract<Api.AuditoriaOpcoesResponse>;

/** Filtros da consulta geral (datas YYYY-MM-DD, inclusivas). */
export type AuditoriaFiltros = {
  tipo?: string;
  de?: string;
  ate?: string;
  autorId?: string;
  origem?: string;
  acao?: string;
  page?: number;
  pageSize?: number;
};
