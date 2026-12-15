import { buildDivisaoPayload, buildParticipantesPayload, definirPrincipal, modoDivisaoPendente, precisaEscolherModoDivisao } from './modo-divisao';

describe('modo-divisao', () => {
  it('exige escolha só com 2+ pessoas e sem padrão', () => {
    expect(precisaEscolherModoDivisao(1)).toBe(false);
    expect(precisaEscolherModoDivisao(2)).toBe(true);
    expect(modoDivisaoPendente(2, '')).toBe(true);
    expect(modoDivisaoPendente(2, undefined)).toBe(true);
    expect(modoDivisaoPendente(2, 'ContaUnica')).toBe(false);
    expect(modoDivisaoPendente(1, '')).toBe(false);
  });

  it('monta o payload de criação com lista completa, valores e modo', () => {
    expect(buildDivisaoPayload(['a'], [], 'ContaUnica')).toEqual({});
    expect(buildDivisaoPayload(['a', 'b'], [], 'ContaPorPessoa')).toEqual({ pagadoresAdicionaisIds: ['a', 'b'], modoDivisao: 'ContaPorPessoa' });
    expect(buildDivisaoPayload(['a', '', 'b'], [60, 40], 'ContaUnica')).toEqual({
      pagadoresAdicionaisIds: ['a', 'b'],
      valoresPorPagador: [60, 40],
      modoDivisao: 'ContaUnica'
    });
  });

  it('monta participantes da atualização (divisão igual quando não há valores)', () => {
    expect(buildParticipantesPayload(['a', 'b'], [70, 30], 100)).toEqual([
      { pessoaId: 'a', valor: 70 },
      { pessoaId: 'b', valor: 30 }
    ]);
    const iguais = buildParticipantesPayload(['a', 'b', 'c'], [], 100);
    expect(iguais.reduce((s, p) => s + Math.round(p.valor * 100), 0)).toBe(10000);
    expect(buildParticipantesPayload(['a'], [], 100)).toEqual([]);
  });

  it('definirPrincipal leva a pessoa e o valor dela para o topo', () => {
    expect(definirPrincipal(['a', 'b', 'c'], [1, 2, 3], 'c')).toEqual({ ids: ['c', 'a', 'b'], valores: [3, 1, 2] });
    expect(definirPrincipal(['a', 'b'], [], 'b')).toEqual({ ids: ['b', 'a'], valores: [] });
    expect(definirPrincipal(['a', 'b'], [1, 2], 'x')).toEqual({ ids: ['a', 'b'], valores: [1, 2] });
  });
});
