import { cartaoSchema, contaBancariaSchema, firstSchemaError, pessoaSchema } from './schemas';

describe('firstSchemaError (ARQ-04)', () => {
  it('valida só os campos informados, com as mensagens do formulário completo', () => {
    expect(firstSchemaError(pessoaSchema, { nome: '  ', tipoPessoa: 'Fisica' })).toBe('Nome é obrigatório.');
    expect(firstSchemaError(pessoaSchema, { nome: 'Ana', tipoPessoa: 'Fisica' })).toBeUndefined();
    expect(firstSchemaError(contaBancariaSchema, { nome: 'Conta', banco: '' })).toBe('Banco é obrigatório.');
  });

  it('o quick-add de cartão herda as regras de final e dias', () => {
    const base = { nome: 'Nu', bandeira: 'Visa', numeroFinal: '1234', diaFechamentoFatura: 1, diaVencimentoFatura: 10 };
    expect(firstSchemaError(cartaoSchema, base)).toBeUndefined();
    expect(firstSchemaError(cartaoSchema, { ...base, numeroFinal: '12' })).toBe('Número final deve possuir 4 dígitos.');
    expect(firstSchemaError(cartaoSchema, { ...base, diaVencimentoFatura: 40 })).toBe('Dia de vencimento deve estar entre 1 e 31.');
  });
});
