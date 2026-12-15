import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

export type ConfiguracaoNotificacao = ApiContract<Api.ConfiguracaoNotificacaoResponse, 'emailDestinatario'>;

export type SalvarConfiguracaoNotificacaoPayload = ConfiguracaoNotificacao;

export type PushSubscriptionRecord = ApiContract<Api.PushSubscriptionResponse>;

export type RegistrarPushSubscriptionPayload = ApiContract<Api.RegistrarPushSubscriptionRequest>;

export type VapidPublicKeyResponse = ApiContract<Api.VapidPublicKeyResponse>;

export type PreferenciaTipoAlerta = ApiContract<Api.PreferenciaTipoAlertaResponse>;

export type PreferenciasAlerta = Omit<ApiContract<Api.PreferenciasAlertaResponse, 'emailDestinatario'>, 'tipos'> & {
  tipos: PreferenciaTipoAlerta[];
};

export type SalvarPreferenciaTipoAlertaPayload = ApiContract<Api.SalvarPreferenciaTipoAlertaRequest>;

export type SalvarPreferenciasAlertaPayload = Omit<
  ApiContract<Api.SalvarPreferenciasAlertaRequest, 'emailDestinatario' | 'fusoHorario'>,
  'tipos'
> & { tipos: SalvarPreferenciaTipoAlertaPayload[] };

export type AlertaAtivo = ApiContract<Api.AlertaAtivoResponse, 'data' | 'valor' | 'link'>;

export type RecorrenciaAviso = ApiContract<Api.RecorrenciaAvisoResponse>;
