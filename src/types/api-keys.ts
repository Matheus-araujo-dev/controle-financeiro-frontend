import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

export type ApiKey = ApiContract<Api.ApiKeyResponse, 'expiraEmUtc' | 'ultimoUsoEmUtc'>;

export type ApiKeyCriada = ApiContract<Api.ApiKeyCriadaResponse, 'expiraEmUtc'>;

export type CriarApiKeyPayload = ApiContract<Api.CriarApiKeyRequest, never, 'expiraEmUtc'>;
