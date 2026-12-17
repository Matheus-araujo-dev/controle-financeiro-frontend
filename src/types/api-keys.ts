import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

/** Escopos que podem ser pedidos ao criar uma chave. */
export type ApiKeyEscopoCriacao = 'Leitura' | 'Escrita' | 'Worker';

/** `Legado`: chave criada antes de existirem escopos; continua funcionando como antes. */
export type ApiKeyEscopo = ApiKeyEscopoCriacao | 'Legado';

export type ApiKey = Omit<ApiContract<Api.ApiKeyResponse, 'expiraEmUtc' | 'ultimoUsoEmUtc' | 'usuarioId' | 'usuarioNome'>, 'escopo'> & { escopo: ApiKeyEscopo };

export type ApiKeyCriada = Omit<ApiContract<Api.ApiKeyCriadaResponse, 'expiraEmUtc' | 'usuarioId'>, 'escopo'> & { escopo: ApiKeyEscopo };

export type CriarApiKeyPayload = Omit<ApiContract<Api.CriarApiKeyRequest, never, 'expiraEmUtc' | 'escopo'>, 'escopo'> & {
  /** Omitido: o servidor assume `Escrita`. */
  escopo?: ApiKeyEscopoCriacao;
};
