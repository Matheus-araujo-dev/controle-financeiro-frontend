import axios, { AxiosError, type AxiosResponse } from 'axios';
import { apiClient, authHeadersForFetch, renewSessionForFetch } from './api-client';
import { API_ERROR_FALLBACK_MESSAGE } from './api-error';

import type * as Api from '../../types/generated/api';
import type { ApiContract } from '../../types/api-contract';

// API-08: todos derivados do contrato gerado; só os campos de domínio fechado são estreitados.
export type AgentePerguntarRequest = ApiContract<Api.AgentePerguntarRequest, never, 'conversaId'>;

export type AgentFileOutputDto = ApiContract<Api.AgentFileOutputDto>;

export type AgentePerguntarResponse = Omit<ApiContract<Api.AgentePerguntarResponse, 'arquivos', 'arquivos'>, 'arquivos'> & {
  arquivos?: AgentFileOutputDto[] | null;
};

export type WhatsappStatusResponse = ApiContract<Api.WhatsappPerfilResponse, 'telefone' | 'verificadoEm', 'verificacaoPendente'>;

export type WhatsappRegistrarRequest = ApiContract<Api.WhatsappRegistrarRequest>;

export type WhatsappAlertasResponse = ApiContract<Api.WhatsappAlertasResponse>;

export type WhatsappBridgeQrResponse = Omit<ApiContract<Api.WhatsappBridgeQrResponse, 'qr'>, 'status'> & {
  status: 'disconnected' | 'qr' | 'connected' | 'error';
};

export type AgenteInsight = Omit<ApiContract<Api.AgenteInsight, never, 'valor'>, 'tipo'> & {
  tipo: 'ALERTA' | 'POSITIVO' | 'DICA' | 'INFO';
};

export type AgenteInsightsResponse = Omit<ApiContract<Api.AgenteInsightsResponse>, 'insights'> & { insights: AgenteInsight[] };

export type AgenteCategorizacaoItem = ApiContract<Api.AgenteCategorizacaoItem, 'contaGerencialId' | 'contaGerencialDescricao'>;

export type AgenteCategorizarResponse = Omit<ApiContract<Api.AgenteCategorizarResponse>, 'itens'> & { itens: AgenteCategorizacaoItem[] };

export type ConversaResumo = ApiContract<Api.ConversaResumoResponse, 'ultimaMensagemUtc' | 'ultimaMensagemResumo'>;

export type ConversaMensagem = Omit<ApiContract<Api.ConversaMensagemResponse>, 'papel'> & { papel: 'user' | 'assistant' | string };

export type ConversaDetalhe = Omit<ApiContract<Api.ConversaDetalheResponse>, 'mensagens'> & { mensagens: ConversaMensagem[] };

export const agenteApi = {
  obterStatusWhatsapp: async (): Promise<WhatsappStatusResponse> => {
    const { data } = await apiClient.get<WhatsappStatusResponse>('/perfil/whatsapp');
    return data;
  },

  registrarWhatsapp: async (request: WhatsappRegistrarRequest): Promise<WhatsappStatusResponse> => {
    const { data } = await apiClient.put<WhatsappStatusResponse>('/perfil/whatsapp', request);
    return data;
  },

  desativarWhatsapp: async (): Promise<void> => {
    await apiClient.delete('/perfil/whatsapp');
  },

  obterAlertasWhatsapp: async (): Promise<WhatsappAlertasResponse> => {
    const { data } = await apiClient.get<WhatsappAlertasResponse>('/perfil/whatsapp/alertas');
    return data;
  },

  salvarAlertasWhatsapp: async (request: WhatsappAlertasResponse): Promise<WhatsappAlertasResponse> => {
    const { data } = await apiClient.put<WhatsappAlertasResponse>('/perfil/whatsapp/alertas', request);
    return data;
  },

  obterQrWhatsapp: async (): Promise<WhatsappBridgeQrResponse> => {
    const { data } = await apiClient.get<WhatsappBridgeQrResponse>('/perfil/whatsapp/qr');
    return data;
  },

  // API-11: falha (inclusive 401 sem renovação) chega ao card como erro; o interceptor só não mostra toast.
  obterInsights: async (mesReferencia: string): Promise<AgenteInsightsResponse> => {
    const { data } = await apiClient.post<AgenteInsightsResponse | null>(
      '/agente/insights',
      { mesReferencia },
      { timeout: 60_000, _silentError: true }
    );
    return data?.insights ? data : { insights: [], tokensUsados: 0 };
  },

  categorizar: async (descricoes: string[], signal?: AbortSignal): Promise<AgenteCategorizarResponse> => {
    const { data } = await apiClient.post<AgenteCategorizarResponse>('/agente/categorizar', { descricoes }, { timeout: 30_000, ...(signal ? { signal } : {}) });
    return data;
  },

  listarConversas: async (): Promise<ConversaResumo[]> => {
    const { data } = await apiClient.get<ConversaResumo[]>('/agente/conversas');
    return data;
  },

  obterConversa: async (id: string): Promise<ConversaDetalhe> => {
    const { data } = await apiClient.get<ConversaDetalhe>(`/agente/conversas/${id}`);
    return data;
  },

  perguntarStream,
};

// ── Streaming (API-09) ──────────────────────────────────────────────────────

/** Eventos de `perguntar-stream` (`AgenteStreamEventDto`) + o evento final `resultado`. */
export type AgenteStreamEvent =
  | { tipo: 'processando' | 'ferramenta' | 'texto' | 'erro'; dados: string }
  | { tipo: 'arquivo'; arquivo: AgentFileOutputDto }
  | { tipo: 'concluido' };

export type PerguntarStreamRequest = AgentePerguntarRequest & { arquivo?: File | null };

export type PerguntarStreamOptions = { signal?: AbortSignal; onEvent?: (event: AgenteStreamEvent) => void };

/** Erro com o formato do Axios, para `getApiErrorMessage`/`isLlmUnavailableError` funcionarem igual. */
function streamHttpError(status: number, data: unknown): AxiosError {
  const response = { status, statusText: '', headers: {}, config: {}, data } as AxiosResponse;
  const message = data && typeof data === 'object' && typeof (data as { message?: unknown }).message === 'string'
    ? (data as { message: string }).message
    : API_ERROR_FALLBACK_MESSAGE;
  return new AxiosError(message, AxiosError.ERR_BAD_RESPONSE, undefined, undefined, response);
}

async function readJson(response: Response) {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/** Interpreta um bloco SSE (`event:`/`data:`); devolve `null` para comentários e blocos vazios. */
export function parseSseBlock(block: string): { event: string; data: string } | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue;
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  return data.length ? { event, data: data.join('\n') } : null;
}

/**
 * Chat por SSE com `fetch` + `ReadableStream` (EventSource não envia Authorization). Repassa os eventos de
 * progresso a `onEvent` e resolve com o `resultado` final; `signal` cancela ("Parar").
 */
async function perguntarStream(request: PerguntarStreamRequest, options: PerguntarStreamOptions = {}): Promise<AgentePerguntarResponse> {
  const baseUrl = apiClient.defaults.baseURL ?? '';
  const comArquivo = !!request.arquivo;

  const send = (headers: Record<string, string>) => {
    let body: BodyInit;
    if (comArquivo) {
      const form = new FormData();
      form.append('mensagem', request.mensagem);
      form.append('arquivo', request.arquivo!);
      if (request.conversaId) form.append('conversaId', request.conversaId);
      body = form;
    } else {
      headers = { ...headers, 'Content-Type': 'application/json' };
      body = JSON.stringify({ mensagem: request.mensagem, ...(request.conversaId ? { conversaId: request.conversaId } : {}) });
    }
    return fetch(`${baseUrl}/agente/${comArquivo ? 'perguntar-stream-com-arquivo' : 'perguntar-stream'}`, {
      method: 'POST',
      headers: { Accept: 'text/event-stream', ...headers },
      body,
      signal: options.signal,
      credentials: 'same-origin',
    });
  };

  let response = await send(authHeadersForFetch());
  if (response.status === 401) {
    const renewed = await renewSessionForFetch();
    if (renewed.status !== 'renewed') throw streamHttpError(401, await readJson(response));
    response = await send({ Authorization: `Bearer ${renewed.token}` });
  }
  if (!response.ok || !response.body) throw streamHttpError(response.status, await readJson(response));

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let resultado: AgentePerguntarResponse | null = null;
  let erro: string | null = null;

  const handle = (block: string) => {
    const parsed = parseSseBlock(block);
    if (!parsed) return;
    let payload: unknown;
    try {
      payload = JSON.parse(parsed.data);
    } catch {
      return;
    }
    if (parsed.event === 'resultado') {
      resultado = payload as AgentePerguntarResponse;
      return;
    }
    const evento = payload as { tipo?: string; dados?: string | null; arquivo?: AgentFileOutputDto | null };
    switch (evento.tipo) {
      case 'processando':
      case 'ferramenta':
      case 'texto':
        options.onEvent?.({ tipo: evento.tipo, dados: evento.dados ?? '' });
        break;
      case 'arquivo':
        if (evento.arquivo) options.onEvent?.({ tipo: 'arquivo', arquivo: evento.arquivo });
        break;
      case 'concluido':
        options.onEvent?.({ tipo: 'concluido' });
        break;
      case 'erro':
        erro = evento.dados || API_ERROR_FALLBACK_MESSAGE;
        options.onEvent?.({ tipo: 'erro', dados: erro });
        break;
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = done ? '' : blocks.pop() ?? '';
    blocks.forEach(handle);
    if (done) break;
  }

  if (erro) throw new Error(erro);
  if (!resultado) throw new Error('A resposta foi interrompida antes de terminar. Tente novamente.');
  return resultado;
}

export const isAbortError = (error: unknown) =>
  axios.isCancel(error) || (error instanceof DOMException && error.name === 'AbortError') || (error as { name?: string } | null)?.name === 'AbortError';
