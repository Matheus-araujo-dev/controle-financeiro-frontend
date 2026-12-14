import {
  abaInicial, agruparPorEstabelecimento, analisarSessao, aplicarAoEstabelecimento, aplicarLote, contarSituacoes, criarLinhas, emBlocos,
  filtrarItens, gravarCopiaLocal, irmaosDoEstabelecimento, itensParaConfirmar, lerCopiaLocal, montarLote, nomeDaOpcao, ordenarItens,
  origemDoItem, resumoLeituraParcial, temCamposLote, textoLeituraParcial
} from './conciliacao-fatura-revisao';
import { CONTEXTO_FATURA, candidato, contaSistema, itemFatura, memoriaFatura, sessaoFatura } from './revisao-fatura-fixtures';

const sug = (confianca: number, origem: 'ia' | 'cadastro', extra: { recebedorId?: string; contaGerencialId?: string } = {}) => ({
  itemId: 'x', descricao: null, pagadorId: null, recebedorId: extra.recebedorId ?? null, contaGerencialId: extra.contaGerencialId ?? null, confianca, origem
});
const linhas = (session = sessaoFatura()) => criarLinhas(session, CONTEXTO_FATURA);

describe('origem do preenchimento', () => {
  it('prioriza memória sobre sugestão e mostra a confiança', () => {
    const origem = origemDoItem({ preferencias: memoriaFatura(), sugestao: sug(0.4, 'ia') });
    expect(origem).toMatchObject({ origem: 'memoria', rotulo: 'Memória · 95%', baixaConfianca: false });
    expect(origem?.descricao).toContain('95% de confiança');
  });
  it('marca sugestão por IA de baixa confiança e limita o percentual', () => {
    expect(origemDoItem({ preferencias: null, sugestao: sug(0.3, 'ia') })).toMatchObject({ rotulo: 'IA · 30%', baixaConfianca: true });
    expect(origemDoItem({ preferencias: null, sugestao: sug(7, 'cadastro') })).toMatchObject({ rotulo: 'Cadastro · 100%', baixaConfianca: false });
    expect(origemDoItem({ preferencias: memoriaFatura({ origem: 'historico', confianca: null }), sugestao: null })).toMatchObject({ rotulo: 'Histórico', confianca: null });
  });
  it('não mostra selo sem origem conhecida', () => {
    expect(origemDoItem({ preferencias: null, sugestao: null })).toBeNull();
    expect(origemDoItem({ preferencias: memoriaFatura({ origem: 'outra' as never }), sugestao: null })).toBeNull();
  });
  it('resolve o nome de uma opção', () => {
    const options = [{ value: 'a', label: 'Ana' }, { value: 'b', label: 1, displayText: 'Bia' }, { value: 'c', label: 2 }];
    expect(nomeDaOpcao(options, 'a')).toBe('Ana');
    expect(nomeDaOpcao(options, 'b')).toBe('Bia');
    expect(nomeDaOpcao(options, 'c')).toBe('Não informado');
    expect(nomeDaOpcao(options, null)).toBe('Não informado');
  });
});

describe('linhas iniciais', () => {
  it('chega preenchida: memória, vínculo claro, sugestão e pagador padrão do cartão', () => {
    const rows = linhas();
    expect(rows.i1).toMatchObject({ vinculo: 'novo', pagadorId: 'pag1', recebedorId: 'rec2', selecionado: true });
    expect(rows.i2).toMatchObject({ vinculo: 'conta1', selecionado: true, usarValor: false, aceitarParcela: false });
    expect(rows.i3).toMatchObject({ vinculo: 'novo', descricao: 'Uber', recebedorId: 'rec3', pagadorId: 'pag1' });
    expect(rows.i3.rateios).toEqual([{ contaGerencialId: 'cg3', valor: 23.5 }]);
    expect(rows.i5).toMatchObject({ vinculo: 'novo', pagadorId: 'pag1', recebedorId: '' });
  });
  it('não pré-escolhe vínculo divergente, disputado ou pouco claro', () => {
    const session = sessaoFatura({
      contasSistema: [contaSistema('c1', 10), contaSistema('c2', 20), contaSistema('c3', 30)],
      itens: [
        itemFatura('a', 'A', 10, { candidatos: [candidato('c1', { parcelamentoDivergente: true })] }),
        itemFatura('b', 'B', 20, { candidatos: [candidato('c2')] }),
        itemFatura('c', 'C', 20, { candidatos: [candidato('c2')] }),
        itemFatura('d', 'D', 30, { candidatos: [candidato('c3', { correspondenciaClara: false })] })
      ]
    });
    const rows = linhas(session);
    expect([rows.a.vinculo, rows.b.vinculo, rows.c.vinculo, rows.d.vinculo]).toEqual(['', '', '', '']);
    const analises = analisarSessao(session, rows);
    expect(analises.a.motivo).toContain('parcelamento diferente');
    expect(analises.b.motivo).toContain('Escolha um lançamento');
  });
  it('sugestão por IA de baixa confiança entra desmarcada; rascunho salvo e vínculo já feito prevalecem', () => {
    const base = linhas().i1;
    const session = sessaoFatura({
      itens: [
        itemFatura('a', 'A', 10, { sugestao: sug(0.2, 'ia', { recebedorId: 'rec3', contaGerencialId: 'cg3' }) }),
        itemFatura('b', 'B', 10, { rascunho: { ...base, vinculo: 'ignorar', selecionado: false } }),
        itemFatura('c', 'C', 55.9, { status: 'Conciliado', contaPagarVinculadaId: 'conta1' })
      ]
    });
    const rows = linhas(session);
    expect(rows.a.selecionado).toBe(false);
    expect(rows.b).toMatchObject({ vinculo: 'ignorar', selecionado: false });
    expect(rows.c.vinculo).toBe('conta1');
  });
});

describe('situação dos itens', () => {
  it('classifica prontos, faltando dados e concluídos, e escolhe a aba inicial', () => {
    const session = sessaoFatura();
    session.itens[0].status = 'Conciliado';
    const analises = analisarSessao(session, linhas(session));
    expect(Object.values(analises).map((a) => a.situacao)).toEqual(['concluido', 'pronto', 'pronto', 'pronto', 'faltamDados']);
    expect(analises.i5.motivo).toContain('Complete descrição');
    const contadores = contarSituacoes(session, analises);
    expect(contadores).toEqual({ pronto: 3, faltamDados: 1, conferir: 0, concluido: 1, todos: 5 });
    expect(abaInicial(contadores)).toBe('faltamDados');
    expect(abaInicial({ ...contadores, faltamDados: 0, conferir: 2 })).toBe('conferir');
    expect(abaInicial({ ...contadores, faltamDados: 0 })).toBe('pronto');
    expect(abaInicial({ pronto: 0, faltamDados: 0, conferir: 0, concluido: 5, todos: 5 })).toBe('todos');
    expect(contarSituacoes(session, {}).conferir).toBe(5);
  });
  it('monta o vínculo com o valor esperado e sem reembolso quando a conta já tem grupo', () => {
    const session = sessaoFatura({ contasSistema: [contaSistema('conta1', 55.9, { grupoReembolsoId: 'g1' })] });
    const rows = linhas(session);
    rows.i2 = { ...rows.i2, gerarReembolso: true };
    expect(analisarSessao(session, rows).i2.acao).toEqual({
      itemId: 'i2', acao: 'vincular',
      vincular: expect.objectContaining({ contaPagarId: 'conta1', valorEsperadoSistema: 55.9, usarValorFatura: false, aceitarParcelaDivergente: false, reembolso: null })
    });
  });
  it('pede conferência para valor diferente, parcela diferente, conta ausente ou já usada', () => {
    const session = sessaoFatura({
      contasSistema: [contaSistema('c1', 50), contaSistema('c2', 20, { numeroParcela: 2, quantidadeParcelas: 3 })],
      itens: [itemFatura('a', 'A', 55), itemFatura('b', 'B', 20), itemFatura('c', 'C', 50), itemFatura('d', 'D', 9)]
    });
    let rows = linhas(session);
    rows = { ...rows, a: { ...rows.a, vinculo: 'c1' }, b: { ...rows.b, vinculo: 'c2' }, c: { ...rows.c, vinculo: 'c1' }, d: { ...rows.d, vinculo: 'sumiu' } };
    const analises = analisarSessao(session, rows);
    expect(analises.a).toMatchObject({ situacao: 'conferir', motivo: expect.stringContaining('valores são diferentes') });
    expect(analises.b).toMatchObject({ situacao: 'conferir', motivo: expect.stringContaining('parcelamento é diferente') });
    expect(analises.c).toMatchObject({ situacao: 'conferir', motivo: expect.stringContaining('já foi escolhido') });
    expect(analises.d).toMatchObject({ situacao: 'conferir', motivo: expect.stringContaining('não está mais disponível') });

    rows = { ...rows, a: { ...rows.a, usarValor: true }, b: { ...rows.b, aceitarParcela: true } };
    const aceitas = analisarSessao(session, rows);
    expect(aceitas.a.acao).toMatchObject({ vincular: { usarValorFatura: true, aceitarParcelaDivergente: false } });
    expect(aceitas.b.acao).toMatchObject({ vincular: { aceitarParcelaDivergente: true } });
  });
  it('reembolso incompleto num vínculo vira "faltam dados" e linha ausente vira "conferir"', () => {
    const session = sessaoFatura();
    const rows = linhas(session);
    rows.i2 = { ...rows.i2, gerarReembolso: true };
    expect(analisarSessao(session, rows).i2).toMatchObject({ situacao: 'faltamDados', motivo: expect.stringContaining('pagador do reembolso') });
    const { i1: _fora, ...semI1 } = rows;
    expect(analisarSessao(session, semI1).i1.situacao).toBe('conferir');
  });
});

describe('busca, ordem e agrupamento', () => {
  const session = sessaoFatura();
  const rows = linhas(session);
  const analises = analisarSessao(session, rows);
  it('filtra por aba e busca sem acento, mantendo o item aberto', () => {
    const ids = (filtro: Partial<Parameters<typeof filtrarItens>[1]>) =>
      filtrarItens(session.itens, { aba: 'todos', busca: '', analises, rows, ...filtro }).map((i) => i.id);
    expect(ids({ aba: 'pronto' })).toEqual(['i1', 'i2', 'i3', 'i4']);
    expect(ids({ aba: 'faltamDados' })).toEqual(['i5']);
    expect(ids({ busca: 'preço' })).toEqual(['i1']);
    expect(ids({ busca: 'uber' })).toEqual(['i3', 'i4']);
    expect(ids({ aba: 'faltamDados', fixoId: 'i1' })).toEqual(['i1', 'i5']);
  });
  it('ordena por valor e agrupa por estabelecimento', () => {
    expect(ordenarItens(session.itens, 'arquivo')).toBe(session.itens);
    expect(ordenarItens(session.itens, 'maior').map((i) => i.id)).toEqual(['i1', 'i2', 'i4', 'i3', 'i5']);
    expect(ordenarItens(session.itens, 'menor')[0].id).toBe('i5');
    const grupos = agruparPorEstabelecimento([...session.itens, itemFatura('x', '***', 1)]);
    expect(grupos.map((g) => [g.nome, g.itens.length])).toEqual([['SUPERMERCADO BOM PRECO', 1], ['NETFLIX.COM', 1], ['UBER *TRIP', 2], ['LOJA DESCONHECIDA 123', 1], ['***', 1]]);
    expect(grupos[2].total).toBeCloseTo(54.7);
    expect(irmaosDoEstabelecimento(session.itens, 'i3').map((i) => i.id)).toEqual(['i4']);
    expect(irmaosDoEstabelecimento(session.itens, 'nao-existe')).toEqual([]);
  });
});

describe('preenchimento em lote', () => {
  it('preenche vários campos de uma vez só nas linhas que criam lançamento', () => {
    const session = sessaoFatura();
    const rows = linhas(session);
    expect(temCamposLote({})).toBe(false);
    expect(temCamposLote({ pagadorId: '' })).toBe(false);
    expect(temCamposLote({ pagadorId: 'p' })).toBe(true);
    const resultado = aplicarLote(rows, session.itens, { pagadorId: 'pag9', recebedorId: 'rec9', contaGerencialId: 'cg9' });
    expect(resultado.alterados).toEqual(['i1', 'i3', 'i4', 'i5']);
    expect(resultado.rows.i5).toMatchObject({ pagadorId: 'pag9', recebedorId: 'rec9', rateios: [{ contaGerencialId: 'cg9', valor: 23.3 }] });
    expect(resultado.rows.i2).toBe(rows.i2);
  });
  it('com "só vazios" mantém o que já estava preenchido e usa o responsável da conta', () => {
    const session = sessaoFatura({ pagadorPadraoId: null });
    const rows = linhas(session);
    const resultado = aplicarLote(rows, session.itens, { recebedorId: 'rec9', contaGerencialId: 'cg9' }, { soVazios: true, despesas: [{ value: 'cg9', responsavelPadraoId: 'resp' }] });
    expect(resultado.alterados).toEqual(['i5']);
    expect(resultado.rows.i5).toMatchObject({ recebedorId: 'rec9', pagadorId: 'resp' });
    expect(resultado.rows.i3.recebedorId).toBe('rec3');
  });
  it('liga reembolso só em compras e permite ignorar em massa', () => {
    const session = sessaoFatura({ itens: [itemFatura('a', 'A', 10), itemFatura('b', 'ESTORNO', -5), itemFatura('c', 'C', 3, { status: 'Ignorado' })] });
    const rows = linhas(session);
    const reembolso = aplicarLote(rows, session.itens, { reembolsoPagadorId: 'dev', reembolsoFormaPagamentoId: 'pix', reembolsoVencimento: '2026-05-01', reembolsoContaGerencialId: 'rec' });
    expect(reembolso.alterados).toEqual(['a']);
    expect(reembolso.rows.a).toMatchObject({
      gerarReembolso: true,
      reembolso: { pagadoresIds: ['dev'], formaPagamentoId: 'pix', dataVencimento: '2026-05-01', rateios: [{ contaGerencialId: 'rec', valor: 10 }] }
    });
    const mantido = aplicarLote(reembolso.rows, session.itens, { reembolsoPagadorId: 'outro', reembolsoFormaPagamentoId: 'ted', gerarReembolso: false }, { soVazios: true });
    expect(mantido.rows.a).toMatchObject({ gerarReembolso: false, reembolso: { pagadoresIds: ['dev'], formaPagamentoId: 'pix' } });
    const ignorados = aplicarLote(rows, session.itens, { vinculo: 'ignorar' });
    expect(ignorados.alterados).toEqual(['a', 'b']);
    expect(aplicarLote({ ...rows, a: { ...rows.a, vinculo: '' } }, session.itens, { vinculo: 'ignorar' }, { soVazios: true }).alterados).toEqual(['a']);
  });
});

describe('aplicar a todos deste estabelecimento', () => {
  it('copia a decisão para os irmãos, rateando pelo valor de cada um', () => {
    const session = sessaoFatura();
    let rows = linhas(session);
    rows = {
      ...rows,
      i3: {
        ...rows.i3, descricao: 'Corrida', pagadorId: 'pag7', pagadoresAdicionaisIds: ['pag8'], ehRecorrente: true, gerarReembolso: true,
        rateios: [{ contaGerencialId: 'a', valor: 11.75 }, { contaGerencialId: 'b', valor: 11.75 }],
        reembolso: { ...rows.i3.reembolso, pagadoresIds: ['dev'], formaPagamentoId: 'pix', rateios: [{ contaGerencialId: 'rec', valor: 23.5 }] }
      }
    };
    const resultado = aplicarAoEstabelecimento(rows, 'i3', session.itens);
    expect(resultado.alterados).toEqual(['i4']);
    expect(resultado.rows.i4).toMatchObject({
      descricao: 'Corrida', pagadorId: 'pag7', pagadoresAdicionaisIds: ['pag8'], ehRecorrente: true, gerarReembolso: true, selecionado: true,
      rateios: [{ contaGerencialId: 'a', valor: 15.6 }, { contaGerencialId: 'b', valor: 15.6 }],
      reembolso: { pagadoresIds: ['dev'], formaPagamentoId: 'pix', valorTotal: 31.2, rateios: [{ contaGerencialId: 'rec', valor: 31.2 }] }
    });
  });
  it('propaga "ignorar", preserva irmão já vinculado e não faz nada a partir de um vínculo', () => {
    const session = sessaoFatura();
    const rows = linhas(session);
    const ignorar = aplicarAoEstabelecimento({ ...rows, i3: { ...rows.i3, vinculo: 'ignorar' } }, 'i3', session.itens);
    expect(ignorar.rows.i4.vinculo).toBe('ignorar');
    const vinculado = aplicarAoEstabelecimento({ ...rows, i4: { ...rows.i4, vinculo: 'conta1' } }, 'i3', session.itens);
    expect(vinculado.alterados).toEqual([]);
    expect(aplicarAoEstabelecimento(rows, 'i2', session.itens).alterados).toEqual([]);
    expect(aplicarAoEstabelecimento(rows, 'nao-existe', session.itens).rows).toBe(rows);
    // Descrição igual à do banco não sobrescreve a do irmão.
    const semAjuste = aplicarAoEstabelecimento({ ...rows, i3: { ...rows.i3, descricao: 'UBER *TRIP' }, i4: { ...rows.i4, descricao: 'Minha' } }, 'i3', session.itens);
    expect(semAjuste.rows.i4.descricao).toBe('Minha');
  });
});

describe('confirmação em lote', () => {
  it('envia só os prontos e marcados, na ordem do arquivo', () => {
    const session = sessaoFatura();
    const rows = linhas(session);
    rows.i3 = { ...rows.i3, selecionado: false };
    rows.i5 = { ...rows.i5, vinculo: 'ignorar' };
    const analises = analisarSessao(session, rows);
    expect(itensParaConfirmar(session, rows, analises).map((i) => i.id)).toEqual(['i1', 'i2', 'i4', 'i5']);
    expect(montarLote(session, rows, analises).map((a) => a.acao)).toEqual(['criar', 'vincular', 'criar', 'ignorar']);
    expect(emBlocos([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(emBlocos([], 2)).toEqual([]);
  });
});

describe('cópia local', () => {
  beforeEach(() => window.localStorage.clear());
  it('grava, lê e apaga a cópia das linhas pendentes', () => {
    const rows = linhas();
    expect(gravarCopiaLocal('k', { i1: rows.i1 })).toBe(true);
    expect(lerCopiaLocal('k')).toEqual({ i1: rows.i1 });
    expect(gravarCopiaLocal('k', {})).toBe(true);
    expect(window.localStorage.getItem('k')).toBeNull();
  });
  it('ignora cópia ilegível, incompleta ou sem chave', () => {
    expect(lerCopiaLocal(null)).toEqual({});
    expect(gravarCopiaLocal(null, {})).toBe(false);
    window.localStorage.setItem('k', '{quebrado');
    expect(lerCopiaLocal('k')).toEqual({});
    window.localStorage.setItem('k', JSON.stringify({ rows: null }));
    expect(lerCopiaLocal('k')).toEqual({});
    window.localStorage.setItem('k', JSON.stringify({ rows: { i1: { descricao: 1 } } }));
    expect(lerCopiaLocal('k')).toEqual({});
  });
  it('avisa quando o navegador recusa a gravação', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cota');
    });
    expect(gravarCopiaLocal('k', linhas())).toBe(false);
    spy.mockRestore();
  });
});

describe('faixa de leitura parcial', () => {
  const moeda = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;
  it('mostra diferença, total impresso e total lido que fecham entre si', () => {
    const session = { diferencaLeitura: 12.4, totalDocumento: 328.7 };
    expect(resumoLeituraParcial(session)).toEqual({ diferenca: 12.4, totalImpresso: 328.7, totalLido: 316.3 });
    expect(textoLeituraParcial(session, false, moeda)).toEqual({
      titulo: 'A leitura deste arquivo foi parcial: faltam R$ 12,40 em relação ao total da fatura.',
      detalhe:
        'Total impresso na fatura: R$ 328,70 · lido no arquivo: R$ 316,30. Confira o arquivo: algum lançamento pode não ter sido lido. Para criar ou vincular itens é preciso aceitar a diferença.'
    });
  });
  it('diferença negativa vira "sobram" e o lido fica acima do impresso', () => {
    const texto = textoLeituraParcial({ diferencaLeitura: -12.5, totalDocumento: 100 }, true, moeda);
    expect(texto.titulo).toBe('Leitura parcial aceita: sobram R$ 12,50 em relação ao total da fatura.');
    expect(texto.detalhe).toBe('Total impresso na fatura: R$ 100,00 · lido no arquivo: R$ 112,50. Você aceitou continuar com a diferença.');
  });
  it('sem total impresso ou sem diferença não inventa números', () => {
    expect(textoLeituraParcial({ diferencaLeitura: 30, totalDocumento: null }, false, moeda).detalhe).not.toContain('Total impresso');
    expect(textoLeituraParcial({ diferencaLeitura: null, totalDocumento: 100 }, false, moeda)).toMatchObject({ titulo: 'A leitura deste arquivo foi parcial.' });
    expect(resumoLeituraParcial({ diferencaLeitura: null, totalDocumento: 100 }).totalLido).toBeNull();
  });
});
