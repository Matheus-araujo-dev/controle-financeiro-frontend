import { financialAccountFormSchema } from './schemas';

const validValues = {
  origemCompraPlanejadaId: '',
  numeroDocumento: '',
  pessoaId: 'p1',
  responsavelId: 'p2',
  dataEmissao: '2026-04-04',
  dataVencimento: '2026-04-20',
  formaPagamentoId: 'f1',
  cartaoId: '',
  contaBancariaId: '',
  dataLiquidacao: '',
  dataCompra: '',
  valorOriginal: 100,
  valorDesconto: 10,
  valorJuros: 5,
  valorMulta: 0,
  quantidadeParcelas: 1,
  descricao: 'Despesa mensal',
  observacao: '',
  rateios: [{ contaGerencialId: 'cg1', valor: 95 }],
  ehRecorrente: false,
  recorrenciaTipoPeriodicidade: 'Mensal',
  recorrenciaTipoDia: 'DiaFixo',
  recorrenciaDiaOrdemMensal: 20,
  recorrenciaDataInicio: '',
  recorrenciaDataFim: '',
  recorrenciaPermiteEdicaoOcorrenciaIndividual: true,
  recorrenciaObservacao: '',
  responsaveisAdicionaisIds: [],
  responsaveisValores: []
};

describe('financialAccountFormSchema', () => {
  it('accepts a payload with rateio matching the valor líquido', () => {
    expect(() => financialAccountFormSchema.parse(validValues)).not.toThrow();
  });

  it('rejects payloads when the rateio total does not close the valor líquido', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        rateios: [{ contaGerencialId: 'cg1', valor: 90 }]
      })
    ).toThrow(/A soma dos rateios deve fechar exatamente o valor líquido/i);
  });

  it('rejeita divisão entre membros que não fecha o valor líquido (BUG-13)', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        responsaveisAdicionaisIds: ['p3'],
        responsaveisValores: [47.5, 47.51]
      })
    ).toThrow(/divisão entre os membros deve somar exatamente o valor líquido/i);
  });

  it('aceita divisão entre membros que fecha em centavos (BUG-13)', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        responsaveisAdicionaisIds: ['p3', 'p4'],
        responsaveisValores: [31.66, 31.67, 31.67],
        modoDivisao: 'ContaUnica'
      })
    ).not.toThrow();
  });

  it('ignora valores por membro de uma seleção antiga (backend divide igualmente)', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        responsaveisAdicionaisIds: ['p3'],
        responsaveisValores: [10, 20, 30],
        modoDivisao: 'ContaPorPessoa'
      })
    ).not.toThrow();
  });

  it('com 2+ responsáveis exige escolher entre uma conta por pessoa e conta única', () => {
    const semEscolha = financialAccountFormSchema.safeParse({ ...validValues, responsaveisAdicionaisIds: ['p3'] });
    expect(semEscolha.success).toBe(false);
    expect(semEscolha.error?.issues.find((i) => i.path[0] === 'modoDivisao')?.message).toMatch(/1 conta para cada pessoa/);
    for (const modoDivisao of ['ContaPorPessoa', 'ContaUnica'] as const) {
      expect(financialAccountFormSchema.safeParse({ ...validValues, responsaveisAdicionaisIds: ['p3'], modoDivisao }).success).toBe(true);
    }
    // Com uma pessoa só não há escolha.
    expect(financialAccountFormSchema.safeParse({ ...validValues, modoDivisao: '' }).success).toBe(true);
  });

  it('rejects payloads without rateio entries', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        rateios: []
      })
    ).toThrow('Informe ao menos um rateio');
  });

  it('rejects recorrência combined with parcelamento', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        ehRecorrente: true,
        quantidadeParcelas: 2
      })
    ).toThrow('Recorrência não pode ser combinada com parcelamento.');
  });

  it('accepts recurring payload without explicit recurrence start date', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        ehRecorrente: true,
        recorrenciaDataInicio: ''
      })
    ).not.toThrow();
  });

  it('accepts recurrence end as month reference and rejects full dates', () => {
    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        ehRecorrente: true,
        recorrenciaDataFim: '2026-08'
      })
    ).not.toThrow();

    expect(() =>
      financialAccountFormSchema.parse({
        ...validValues,
        ehRecorrente: true,
        recorrenciaDataFim: '2026-08-20'
      })
    ).toThrow('Informe o mês final no formato mês/ano.');
  });

  it('R2-FE-41: compra no cartão não é barrada por vencimento anterior à emissão (campos ocultos)', () => {
    const cartao = { ...validValues, cartaoId: 'cartao-1', dataCompra: '2026-03-01', dataVencimento: '2026-03-01', dataEmissao: '2026-03-10' };
    expect(financialAccountFormSchema.safeParse(cartao).success).toBe(true);
    // Fora do cartão a regra continua valendo.
    const semCartao = financialAccountFormSchema.safeParse({ ...cartao, cartaoId: '' });
    expect(semCartao.success).toBe(false);
  });

  it('R2-FE-42/53: valor zerado e dia inválido têm mensagem em português', () => {
    const zerado = financialAccountFormSchema.safeParse({ ...validValues, valorOriginal: 0, rateios: [{ contaGerencialId: 'cg', valor: 0 }] });
    expect(zerado.success).toBe(false);
    const mensagens = zerado.success ? [] : zerado.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    expect(mensagens).toContain('valorOriginal: Informe um valor maior que zero');

    const dia = financialAccountFormSchema.safeParse({ ...validValues, recorrenciaDiaOrdemMensal: 40, valorDesconto: -1 });
    const textos = dia.success ? [] : dia.error.issues.map((issue) => issue.message);
    expect(textos).toContain('Informe um dia entre 1 e 31');
    expect(textos).toContain('O desconto não pode ser negativo');
    for (const texto of textos) expect(texto).not.toMatch(/Too (big|small)|expected|Invalid/i);
  });
});
