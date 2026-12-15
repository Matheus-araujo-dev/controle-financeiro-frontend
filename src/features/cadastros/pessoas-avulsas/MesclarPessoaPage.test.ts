import { contagensMesclagem } from './MesclarPessoaPage';
import type { MesclagemPessoa } from '../../../types/cadastros';

describe('contagensMesclagem', () => {
  it('lista só os tipos com vínculo, com rótulo legível', () => {
    const previa = {
      origemId: 'a', origemNome: 'Padaria', destinoId: 'b', destinoNome: 'Padaria Central', simulado: true,
      contasPagar: 2, contasReceber: 0, participacoes: 0, recorrencias: 0, planos: 0, comprasPlanejadas: 0,
      itensWhatsapp: 0, categoriasMembroPadrao: 0, cartoesPadrao: 0, itensConciliacao: 0,
      memoriasEstabelecimento: 1, chavesPix: 0, total: 3
    } as MesclagemPessoa;
    expect(contagensMesclagem(previa)).toEqual([
      { rotulo: expect.stringMatching(/pagar/i), quantidade: 2 },
      { rotulo: 'Memórias de estabelecimento', quantidade: 1 }
    ]);
  });
});
