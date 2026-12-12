import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

export type TipoEntidadeAnexo = 'contas-pagar' | 'contas-receber' | 'faturas-cartao' | 'compras-planejadas';

export type OrigemAnexo = 'Manual' | 'Whatsapp';

/** API-08: espelha `AnexoResponse` (antes escrito à mão com `nomeArquivo`/`createdAtUtc`, que a API não envia). */
export type AnexoResumo = Omit<ApiContract<Api.AnexoResponse>, 'origem'> & { origem: OrigemAnexo };
