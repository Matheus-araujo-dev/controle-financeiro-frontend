import { readLiquidacaoMemory, writeLiquidacaoMemory } from './liquidacao-memory';

const user = { userId: 'u1', workspace: { id: 'w1' } };

describe('liquidacao-memory', () => {
  afterEach(() => localStorage.clear());

  it('guarda por usuário, espaço e tipo', () => {
    writeLiquidacaoMemory(user, 'pagar', { contaBancariaId: 'cb1', formaPagamentoId: 'f1' });

    expect(readLiquidacaoMemory(user, 'pagar')).toEqual({ contaBancariaId: 'cb1', formaPagamentoId: 'f1' });
    expect(readLiquidacaoMemory(user, 'receber')).toEqual({});
    expect(readLiquidacaoMemory({ userId: 'u1', workspace: { id: 'w2' } }, 'pagar')).toEqual({});
  });

  it('sem sessão ou com conteúdo inválido devolve vazio e não grava', () => {
    writeLiquidacaoMemory(null, 'pagar', { contaBancariaId: 'cb1' });
    expect(localStorage.length).toBe(0);
    expect(readLiquidacaoMemory(null, 'pagar')).toEqual({});

    localStorage.setItem('liquidacao-last:u1:w1:pagar', '{quebrado');
    expect(readLiquidacaoMemory(user, 'pagar')).toEqual({});
  });
});
