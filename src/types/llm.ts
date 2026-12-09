import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

export type ProvedorLlm = 'Anthropic' | 'OpenAiCompatible' | 'Muse';

export const PROVEDORES_LLM: { valor: ProvedorLlm; rotulo: string; descricao: string }[] = [
  {
    valor: 'Anthropic',
    rotulo: 'Anthropic',
    descricao: 'API da Anthropic (Claude). A chave do provedor é cadastrada abaixo.'
  },
  {
    valor: 'OpenAiCompatible',
    rotulo: 'OpenAI-compatível',
    descricao: 'Qualquer API compatível com a OpenAI (OpenAI, Groq etc.). Exige a BaseUrl do provedor.'
  },
  {
    valor: 'Muse',
    rotulo: 'Muse',
    descricao:
      'O Muse responde às solicitações pela fila interna, sem chamar uma API de provedor. Exige uma chave de API com papel Agente (em Chaves de API) para o worker.'
  }
];

export type ConfiguracaoLlm = ApiContract<
  Api.ConfiguracaoLlmResponse,
  'baseUrl' | 'ultimos4DaChave' | 'atualizadoEm' | 'atualizadoPor'
> & {
  provider: ProvedorLlm;
  origemConfiguracao: 'banco' | 'appsettings';
};

export type SalvarConfiguracaoLlmPayload = Omit<
  ApiContract<Api.SalvarConfiguracaoLlmRequest, 'baseUrl' | 'chave'>,
  'provider'
> & {
  provider: ProvedorLlm;
};
