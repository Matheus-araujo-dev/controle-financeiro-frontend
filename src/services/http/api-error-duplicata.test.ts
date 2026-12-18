import { describe, expect, it } from 'vitest';
import { getContasDuplicadas } from './api-error';

function axiosError(status: number, data: unknown) {
  return { isAxiosError: true, message: 'x', response: { status, data } };
}

describe('getContasDuplicadas', () => {
  const item = {
    id: 'cp-1',
    descricao: 'Aluguel',
    pessoaNome: 'Imobiliária',
    valorLiquido: 1200,
    dataVencimento: '2026-07-10',
    statusNome: 'Pendente',
    statusCodigo: 'PENDENTE'
  };

  it('devolve as contas do aviso CONTA_DUPLICADA do backend', () => {
    const erro = axiosError(409, { code: 'CONTA_DUPLICADA', message: 'Já existe 1 conta parecida.', duplicadas: [item] });
    expect(getContasDuplicadas(erro)).toEqual([item]);
  });

  it('devolve null para outros erros', () => {
    expect(getContasDuplicadas(axiosError(409, { code: 'FATURA_INDISPONIVEL', message: 'x' }))).toBeNull();
    expect(getContasDuplicadas(axiosError(400, { message: 'Descrição longa.' }))).toBeNull();
    expect(getContasDuplicadas(new Error('rede'))).toBeNull();
  });
});
