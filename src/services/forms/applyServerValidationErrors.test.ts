import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { applyApiErrorToForm, applyServerValidationErrors, normalizeServerFieldPath } from './applyServerValidationErrors';

describe('applyServerValidationErrors', () => {
  it('normaliza caminhos JSON de erros de conversão', () => {
    const setter = vi.fn();
    applyServerValidationErrors({ '$.dataDesejada': ['Data inválida.'] }, setter);
    expect(setter).toHaveBeenCalledWith('dataDesejada', 'Data inválida.');
  });
  it('maps the first message of each field to the form setter', () => {
    const setFieldError = vi.fn();

    applyServerValidationErrors(
      {
        nome: ['Nome obrigatório.', 'Não deve aparecer.'],
        email: ['Email inválido.']
      },
      setFieldError
    );

    expect(setFieldError).toHaveBeenNthCalledWith(1, 'nome', 'Nome obrigatório.');
    expect(setFieldError).toHaveBeenNthCalledWith(2, 'email', 'Email inválido.');
  });

  it('ignores fields without messages', () => {
    const setFieldError = vi.fn();

    applyServerValidationErrors(
      {
        nome: []
      },
      setFieldError
    );

    expect(setFieldError).not.toHaveBeenCalled();
  });

  it('normalizes pascal case field names from the backend', () => {
    const setFieldError = vi.fn();

    applyServerValidationErrors(
      {
        Nome: ['Nome obrigatório.']
      },
      setFieldError
    );

    expect(setFieldError).toHaveBeenCalledWith('nome', 'Nome obrigatório.');
  });
});

describe('normalizeServerFieldPath', () => {
  it.each([
    ['Itens[0].ValorUnitario', 'itens.0.valorUnitario'],
    ['$.itens[1].valor', 'itens.1.valor'],
    ['DataVencimento', 'dataVencimento'],
    ['$', '']
  ])('%s → %s', (input, expected) => {
    expect(normalizeServerFieldPath(input)).toBe(expected);
  });
});

describe('applyServerValidationErrors — erros sem campo', () => {
  it('não chama o setter para "request" e devolve a mensagem', () => {
    const setter = vi.fn();
    expect(applyServerValidationErrors({ request: ['Informe ao menos um item.'], Itens: ['Lista vazia.'] }, setter)).toEqual([
      'Informe ao menos um item.'
    ]);
    expect(setter).toHaveBeenCalledOnce();
    expect(setter).toHaveBeenCalledWith('itens', 'Lista vazia.');
  });
});

describe('applyApiErrorToForm', () => {
  function apiError(status: number, data: unknown) {
    const config = { headers: {}, method: 'post' } as InternalAxiosRequestConfig;
    return new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, undefined, {
      data, status, statusText: '', headers: {}, config
    });
  }

  it('leva os erros de VALIDATION_ERROR para os campos do formulário', () => {
    const setError = vi.fn();
    const result = applyApiErrorToForm(
      apiError(400, { code: 'VALIDATION_ERROR', message: 'Um ou mais campos são inválidos.', errors: { Nome: ['Nome obrigatório.'] } }),
      setError
    );
    expect(setError).toHaveBeenCalledWith('nome', { type: 'server', message: 'Nome obrigatório.' });
    expect(result).toEqual({ fieldErrorsApplied: true, message: 'Revise os campos destacados. Nome obrigatório.' });
  });

  it('mostra no resumo os erros de campos que o formulário não exibe', () => {
    const setError = vi.fn();
    const result = applyApiErrorToForm(
      apiError(400, { code: 'VALIDATION_ERROR', message: 'Inválido.', errors: { Nome: ['Nome obrigatório.'], FamiliaId: ['Espaço inválido.'] } }),
      setError,
      { fields: ['nome'] }
    );
    expect(setError).toHaveBeenCalledOnce();
    expect(result.message).toBe('Revise os campos destacados. Nome obrigatório. Espaço inválido.');
  });

  it('devolve a mensagem do backend para 409/422 sem tocar nos campos', () => {
    const setError = vi.fn();
    const result = applyApiErrorToForm(apiError(409, { code: 'CONFLICT', message: 'Já existe um registro com esses dados.', errors: {} }), setError);
    expect(setError).not.toHaveBeenCalled();
    expect(result).toEqual({ fieldErrorsApplied: false, message: 'Já existe um registro com esses dados.' });
  });
});
