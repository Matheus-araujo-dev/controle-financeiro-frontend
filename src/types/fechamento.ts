import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

/** API-08: derivados de `FechamentoMensalResponse`; só `status` é estreitado para os valores do domínio. */
export type FechamentoMensalItem = ApiContract<Api.FechamentoMensalItemResponse, 'valor', 'valor'>;

type FechamentoMensalNullable = 'fechadoPorUsuarioId' | 'fechadoEmUtc' | 'reabertoPorUsuarioId' | 'reabertoEmUtc' | 'justificativaReabertura';

export type FechamentoMensal = Omit<ApiContract<Api.FechamentoMensalResponse, FechamentoMensalNullable, FechamentoMensalNullable>, 'status' | 'itens'> & {
  status: 'Aberto' | 'Fechado' | 'Reaberto';
  itens: FechamentoMensalItem[];
};
