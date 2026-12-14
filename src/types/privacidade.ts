import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

/** `idToken` só existe com login pelo Google; em autenticação de desenvolvimento é omitido. */
export type ExclusaoPayload = ApiContract<Api.ExcluirContaRequest, never, 'idToken'>;

export type ExclusaoDadosResultado = ApiContract<Api.ExclusaoDadosResponse>;
