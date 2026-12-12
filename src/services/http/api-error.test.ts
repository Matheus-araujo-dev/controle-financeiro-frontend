import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  getApiErrorMessage,
  getApiFieldErrors,
  isFaturaIndisponivelError,
  isLlmUnavailableError,
  NETWORK_ERROR_MESSAGE,
  TIMEOUT_MUTATION_MESSAGE,
  TIMEOUT_QUERY_MESSAGE
} from './api-error';

function createAxiosError() {
  return new AxiosError(
    'Bad Request',
    'ERR_BAD_REQUEST',
    { headers: {}, method: 'get', url: '/pessoas' } as InternalAxiosRequestConfig,
    undefined,
    {
      data: {
        code: 'VALIDATION_ERROR',
        message: 'Um ou mais campos são inválidos.',
        errors: {
          nome: ['Nome obrigatório.']
        },
        traceId: 'trace-id'
      },
      status: 400,
      statusText: 'Bad Request',
      headers: {},
      config: { headers: {}, method: 'get', url: '/pessoas' } as InternalAxiosRequestConfig
    }
  );
}

describe('getApiErrorMessage', () => {
  it('returns the backend message with the field messages when the API returns the standard contract', () => {
    expect(getApiErrorMessage(createAxiosError())).toBe('Um ou mais campos são inválidos. Nome obrigatório.');
  });

  it('uses the backend message for 409, 422 and 503 instead of the Axios text', () => {
    for (const [status, code, message] of [
      [409, 'CONFLICT', 'Já existe um registro com esses dados. Recarregue e tente novamente.'],
      [422, 'BUSINESS_RULE', 'O mês já está fechado.'],
      [503, 'LLM_UNAVAILABLE', 'A IA está sem saldo. Configure outra chave em Configurações > IA.']
    ] as const) {
      const config = { headers: {}, method: 'post' } as InternalAxiosRequestConfig;
      const error = new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, undefined, {
        data: { code, message, errors: {}, traceId: 't' }, status, statusText: '', headers: {}, config
      });
      expect(getApiErrorMessage(error)).toBe(message);
    }
  });

  it('never returns the technical Axios text when the response has no contract body', () => {
    const config = { headers: {}, method: 'get' } as InternalAxiosRequestConfig;
    const error = new AxiosError('Request failed with status code 404', 'ERR_BAD_REQUEST', config, undefined, {
      data: '', status: 404, statusText: '', headers: {}, config
    });
    expect(getApiErrorMessage(error)).toBe('Não foi possível concluir a solicitação.');
  });

  it('distinguishes timeouts of mutations (may have completed) from timeouts of queries', () => {
    const post = new AxiosError('timeout of 30000ms exceeded', 'ECONNABORTED', { headers: {}, method: 'post' } as InternalAxiosRequestConfig);
    const get = new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED', { headers: {}, method: 'get' } as InternalAxiosRequestConfig);
    expect(getApiErrorMessage(post)).toBe(TIMEOUT_MUTATION_MESSAGE);
    expect(getApiErrorMessage(get)).toBe(TIMEOUT_QUERY_MESSAGE);
  });

  it('translates network failures', () => {
    expect(getApiErrorMessage(new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(NETWORK_ERROR_MESSAGE);
  });

  it('returns the original error message for non-axios Error instances', () => {
    expect(getApiErrorMessage(new Error('Falha local.'))).toBe('Falha local.');
  });

  it('returns a safe fallback for non-axios errors', () => {
    expect(getApiErrorMessage('boom')).toBe('Não foi possível concluir a solicitação.');
  });
});

describe('getApiFieldErrors', () => {
  it('returns the field dictionary from the backend error contract', () => {
    expect(getApiFieldErrors(createAxiosError())).toEqual({
      nome: ['Nome obrigatório.']
    });
  });

  it('returns an empty dictionary when the axios error has no contract payload', () => {
    expect(getApiFieldErrors(new AxiosError('Network Error'))).toEqual({});
  });

  it('returns an empty dictionary for non-axios errors', () => {
    expect(getApiFieldErrors(new Error('generic'))).toEqual({});
    expect(getApiFieldErrors('string error')).toEqual({});
  });
});

describe('isFaturaIndisponivelError', () => {
  it('returns true when error code is FATURA_INDISPONIVEL', () => {
    const error = new AxiosError(
      'Conflict',
      'ERR_BAD_REQUEST',
      { headers: {} } as InternalAxiosRequestConfig,
      undefined,
      {
        data: { code: 'FATURA_INDISPONIVEL', message: 'Fatura indisponível.', errors: {}, traceId: '' },
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: {} } as InternalAxiosRequestConfig
      }
    );
    expect(isFaturaIndisponivelError(error)).toBe(true);
  });

  it('returns false for errors with a different code', () => {
    expect(isFaturaIndisponivelError(createAxiosError())).toBe(false);
  });

  it('returns false for non-axios errors', () => {
    expect(isFaturaIndisponivelError(new Error('boom'))).toBe(false);
  });
});

describe('isLlmUnavailableError', () => {
  it('returns true when error code is LLM_UNAVAILABLE', () => {
    const error = new AxiosError(
      'Service Unavailable',
      'ERR_BAD_RESPONSE',
      { headers: {} } as InternalAxiosRequestConfig,
      undefined,
      {
        data: {
          code: 'LLM_UNAVAILABLE',
          message: 'O serviço de IA está indisponível no momento. Tente novamente mais tarde.',
          errors: {},
          traceId: ''
        },
        status: 503,
        statusText: 'Service Unavailable',
        headers: {},
        config: { headers: {} } as InternalAxiosRequestConfig
      }
    );
    expect(isLlmUnavailableError(error)).toBe(true);
  });

  it('returns false for errors with a different code', () => {
    expect(isLlmUnavailableError(createAxiosError())).toBe(false);
  });

  it('returns false for non-axios errors', () => {
    expect(isLlmUnavailableError(new Error('boom'))).toBe(false);
  });
});
