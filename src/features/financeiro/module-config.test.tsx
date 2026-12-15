import {
  calculateValorLiquido,
  contasPagarModuleConfig,
  contasReceberModuleConfig,
  resolveFormaPagamentoBehavior,
  resolveStatusTone,
  type FinanceiroFormValues
} from './module-config';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { comprasPlanejadasApi } from '../../services/http/compras-planejadas-api';

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    pessoas: { listar: vi.fn() },
    formasPagamento: { listar: vi.fn() },
    contasBancarias: { listar: vi.fn() },
    cartoes: { listar: vi.fn() },
    contasGerenciais: { listar: vi.fn() }
  }
}));

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    contasPagar: {
      listar: vi.fn(),
      obterPorId: vi.fn(),
      criar: vi.fn(),
      atualizar: vi.fn(),
      alterarFuturas: vi.fn(),
      gerarOcorrencias: vi.fn(),
      pausarRecorrencia: vi.fn(),
      encerrarRecorrencia: vi.fn(),
      liquidar: vi.fn(),
      estornar: vi.fn(),
      cancelar: vi.fn()
    },
    contasReceber: {
      listar: vi.fn(),
      obterPorId: vi.fn(),
      criar: vi.fn(),
      atualizar: vi.fn(),
      alterarFuturas: vi.fn(),
      gerarOcorrencias: vi.fn(),
      pausarRecorrencia: vi.fn(),
      encerrarRecorrencia: vi.fn(),
      liquidar: vi.fn(),
      estornar: vi.fn(),
      cancelar: vi.fn()
    }
  }
}));

vi.mock('../../services/http/compras-planejadas-api', () => ({
  comprasPlanejadasApi: {
    obterPorId: vi.fn()
  }
}));

function formValues(overrides: Partial<FinanceiroFormValues> = {}): FinanceiroFormValues {
  return {
    ...contasPagarModuleConfig.defaultValues,
    origemCompraPlanejadaId: '',
    numeroDocumento: ' DOC-1 ',
    pessoaId: 'pessoa-1',
    responsavelId: 'resp-1',
    dataEmissao: '2026-06-10',
    dataVencimento: '2026-06-20',
    formaPagamentoId: 'forma-1',
    cartaoId: '',
    contaBancariaId: '',
    dataLiquidacao: '',
    valorOriginal: 100,
    valorDesconto: 10,
    valorJuros: 2,
    valorMulta: 3,
    quantidadeParcelas: 2,
    descricao: ' Descricao ',
    observacao: ' Observacao ',
    rateios: [{ contaGerencialId: 'conta-1', valor: 95 }],
    ehRecorrente: true,
    recorrenciaTipoPeriodicidade: 'Mensal',
    recorrenciaTipoDia: 'DiaFixo',
    recorrenciaDiaOrdemMensal: 31,
    recorrenciaDataInicio: '2026-02',
    recorrenciaDataFim: '2026-04',
    recorrenciaPermiteEdicaoOcorrenciaIndividual: false,
    recorrenciaObservacao: ' Recorrencia ',
    ...overrides
  };
}

const detailBase = {
  numeroDocumento: null,
  dataEmissao: '2026-06-10',
  dataVencimento: '2026-06-20',
  formaPagamentoId: 'forma-1',
  cartaoId: null,
  contaBancariaId: null,
  dataLiquidacao: null,
  valorOriginal: 100,
  valorDesconto: 10,
  valorJuros: 2,
  valorMulta: 3,
  quantidadeParcelas: 2,
  descricao: 'Descricao',
  observacao: null,
  rateios: [{ contaGerencialId: 'conta-1', valor: 95 }],
  ehRecorrente: true,
  recorrencia: {
    tipoPeriodicidade: 'Mensal' as const,
    tipoDia: 'DiaUtil' as const,
    diaOrdemMensal: 5,
    dataInicio: '2026-06-01',
    dataFim: null,
    permiteEdicaoOcorrenciaIndividual: true,
    observacao: null
  }
};

describe('financeiro module config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(financeiroApi.contasPagar.criar).mockResolvedValue({ id: 'cp-1' } as never);
    vi.mocked(financeiroApi.contasPagar.atualizar).mockResolvedValue({ id: 'cp-1' } as never);
    vi.mocked(financeiroApi.contasPagar.alterarFuturas).mockResolvedValue({ id: 'cp-1' } as never);
    vi.mocked(financeiroApi.contasPagar.liquidar).mockResolvedValue({ id: 'cp-1' } as never);
    vi.mocked(financeiroApi.contasReceber.criar).mockResolvedValue({ id: 'cr-1' } as never);
    vi.mocked(financeiroApi.contasReceber.atualizar).mockResolvedValue({ id: 'cr-1' } as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({ items: [{ id: 'p1', nome: 'Pessoa' }] } as never);
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue({
      items: [{ id: 'f1', nome: 'Pix', ehCartao: false, baixarAutomaticamente: true }]
    } as never);
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [{ id: 'b1', nome: 'Conta', banco: 'Banco' }] } as never);
    vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue({ items: [{ id: 'c1', nome: 'Visa', numeroFinal: '1234' }] } as never);
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue({
      items: [
        { id: 'g2', codigo: '2.1', descricao: 'Receita', aceitaLancamentos: true },
        { id: 'g1', codigo: '1', descricao: 'Sintetica', aceitaLancamentos: false }
      ]
    } as never);
    vi.mocked(comprasPlanejadasApi.obterPorId).mockResolvedValue({
      id: 'compra-1',
      titulo: 'Notebook',
      link: 'https://example.test/produto',
      valorEstimado: 3000,
      quantidadeParcelasDesejada: null,
      pagadorId: 'resp-2',
      dataDesejada: null,
      contaGerencialId: 'conta-2'
    } as never);
  });

  it('calculates totals, payment behavior and status tones', () => {
    expect(calculateValorLiquido({ valorOriginal: 100, valorDesconto: 10, valorJuros: 2.335, valorMulta: 1 })).toBe(93.34);
    expect(resolveFormaPagamentoBehavior('f-card', [{ label: 'Cartao', value: 'f-card', ehCartao: true, baixarAutomaticamente: false }])).toEqual({
      ehCartao: true,
      baixarAutomaticamente: false
    });
    expect(resolveFormaPagamentoBehavior('missing', [])).toEqual({ ehCartao: false, baixarAutomaticamente: false });
    expect(resolveStatusTone('LIQUIDADA')).toBe('positive');
    expect(resolveStatusTone('CANCELADA')).toBe('neutral');
    expect(resolveStatusTone('EM_FATURA')).toBe('neutral');
    expect(resolveStatusTone('VENCIDA')).toBe('negative');
    expect(resolveStatusTone('PENDENTE')).toBe('warning');
  });

  it('builds payable payloads, recurrence dates and planned purchase defaults', async () => {
    const values = formValues({ origemCompraPlanejadaId: 'compra-1', cartaoId: 'cartao-1', contaBancariaId: 'banco-1' });

    await contasPagarModuleConfig.create(values);
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        origemCompraPlanejadaId: 'compra-1',
        numeroDocumento: 'DOC-1',
        descricao: 'Descricao',
        observacao: 'Observacao',
        cartaoId: 'cartao-1',
        contaBancariaId: 'banco-1',
        pagadorId: 'resp-1',
        recebedorId: 'pessoa-1',
        recorrencia: expect.objectContaining({
          dataInicio: '2026-02-28',
          dataFim: '2026-04-30',
          observacao: 'Recorrencia'
        })
      })
    );

    await contasPagarModuleConfig.update('cp-1', values);
    await contasPagarModuleConfig.alterarFuturas?.('cp-1', values);
    await contasPagarModuleConfig.liquidar?.('cp-1', {
      valorLiquidacao: 90,
      dataLiquidacao: '2026-06-21',
      contaBancariaId: 'banco-1',
      formaPagamentoId: 'forma-1',
      atualizarValorConta: true,
      atualizarRecorrencia: false,
      cancelarValorRestante: false
    });

    expect(financeiroApi.contasPagar.atualizar).toHaveBeenCalled();
    expect(financeiroApi.contasPagar.alterarFuturas).toHaveBeenCalled();
    expect(financeiroApi.contasPagar.liquidar).toHaveBeenCalledWith('cp-1', {
      valorLiquidacao: 90,
      dataLiquidacao: '2026-06-21',
      contaBancariaId: 'banco-1',
      formaPagamentoId: 'forma-1',
      atualizarValorConta: true,
      atualizarRecorrencia: false,
      cancelarValorRestante: false
    });

    await expect(contasPagarModuleConfig.resolveCreateDefaults?.(new URLSearchParams())).resolves.toBeNull();
    await expect(
      contasPagarModuleConfig.resolveCreateDefaults?.(new URLSearchParams('origemCompraPlanejadaId=compra-1'))
    ).resolves.toEqual(
      expect.objectContaining({
        origemCompraPlanejadaId: 'compra-1',
        descricao: 'Notebook',
        quantidadeParcelas: 1,
        observacao: 'Origem: compra planejada\nhttps://example.test/produto'
      })
    );
  });

  it('builds receivable payloads and omits optional recurrence fields when disabled', async () => {
    const values = formValues({
      ehRecorrente: false,
      numeroDocumento: '',
      observacao: '',
      dataLiquidacao: ' ',
      cartaoId: '',
      contaBancariaId: ''
    });

    await contasReceberModuleConfig.create(values);
    await contasReceberModuleConfig.update('cr-1', values);

    expect(financeiroApi.contasReceber.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        numeroDocumento: null,
        observacao: null,
        dataLiquidacao: null,
        cartaoId: null,
        contaBancariaId: null,
        recebedorId: 'pessoa-1',
        pagadorId: 'resp-1',
        recorrencia: null
      })
    );
    expect(financeiroApi.contasReceber.atualizar).toHaveBeenCalledWith(
      'cr-1',
      expect.objectContaining({ recebedorId: 'pessoa-1', pagadorId: 'resp-1' })
    );
  });

  it('maps details back to form values for payable and receivable accounts', () => {
    expect(
      contasPagarModuleConfig.toFormValues({
        ...detailBase,
        origemCompraPlanejadaId: 'compra-1',
        recebedorId: 'pessoa-1',
        pagadorId: null
      } as never)
    ).toEqual(
      expect.objectContaining({
        origemCompraPlanejadaId: 'compra-1',
        pessoaId: 'pessoa-1',
        responsavelId: '',
        formaPagamentoId: 'forma-1',
        recorrenciaTipoDia: 'DiaUtil',
        recorrenciaDataInicio: '2026-06',
        recorrenciaDataFim: ''
      })
    );

    expect(
      contasReceberModuleConfig.toFormValues({
        ...detailBase,
        recebedorId: 'membro-1',
        pagadorId: 'pessoa-2'
      } as never)
    ).toEqual(expect.objectContaining({ pessoaId: 'membro-1', responsavelId: 'pessoa-2', formaPagamentoId: 'forma-1' }));
  });

  it('contas a receber não oferecem formas de pagamento de cartão (BUG-42)', async () => {
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValueOnce({
      items: [
        { id: 'f1', nome: 'Pix', ehCartao: false, baixarAutomaticamente: true },
        { id: 'f2', nome: 'Crédito', ehCartao: true, baixarAutomaticamente: false }
      ],
      page: 1, pageSize: 500, totalItems: 2, totalPages: 1
    } as never);
    await expect(contasReceberModuleConfig.loadFormaPagamentoOptions()).resolves.toEqual([
      { label: 'Pix', value: 'f1', ehCartao: false, baixarAutomaticamente: true }
    ]);
    expect(contasReceberModuleConfig.tipo).toBe('receber');
    expect(contasPagarModuleConfig.tipo).toBe('pagar');
  });

  it('loads select options and builds summary items', async () => {
    await expect(contasPagarModuleConfig.loadPessoaOptions()).resolves.toEqual([
      expect.objectContaining({ label: 'Pessoa', value: 'p1' })
    ]);
    expect(cadastrosApi.pessoas.listar).toHaveBeenCalledWith(expect.objectContaining({ ehRecebedor: true }));

    vi.mocked(cadastrosApi.pessoas.listar).mockClear();
    await expect(contasReceberModuleConfig.loadPessoaOptions()).resolves.toEqual([
      expect.objectContaining({ label: 'Pessoa', value: 'p1' })
    ]);
    // Em contas a receber o campo principal é o Recebedor; os pagadores ficam nos chips.
    expect(cadastrosApi.pessoas.listar).toHaveBeenCalledWith(expect.objectContaining({ ehRecebedor: true }));
    expect(contasReceberModuleConfig.formPersonLabel).toBe('Recebedor');
    expect(contasReceberModuleConfig.personLabel).toBe('Pagador');

    await expect(contasPagarModuleConfig.loadFormaPagamentoOptions()).resolves.toEqual([
      { label: 'Pix', value: 'f1', ehCartao: false, baixarAutomaticamente: true }
    ]);
    await expect(contasPagarModuleConfig.loadContaBancariaOptions()).resolves.toEqual([{ label: 'Conta - Banco', value: 'b1' }]);
    await expect(contasPagarModuleConfig.loadCartaoOptions()).resolves.toEqual([{ label: 'Visa - final 1234', value: 'c1' }]);
    await expect(contasPagarModuleConfig.loadRateioOptions()).resolves.toEqual([
      expect.objectContaining({ value: 'g2', displayText: 'Receita', displayHint: '2.1', label: '2.1 - Receita' })
    ]);
    expect(cadastrosApi.contasGerenciais.listar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'Despesa', ativo: true })
    );

    const summary = contasReceberModuleConfig.buildSummaryItems?.({
      totalRegistros: 2,
      totalPendente: 100,
      totalVencendoHoje: 1,
      totalLiquidado: 30,
      valorTotal: 130
    });

    // UX-W-14: faixa compacta com 3 KPIs; a contagem vira legenda do "Pendente".
    expect(summary?.map((item) => item.key)).toEqual(['total-pendente', 'total-hoje', 'total-liquidado']);
    expect(summary?.[0].tone).toBe('danger');
    expect(summary?.[0].caption).toBe('2 registros no filtro');
  });

  it('keeps direct service delegates wired for recurring actions', async () => {
    await contasPagarModuleConfig.estornar?.('cp-1');
    await contasPagarModuleConfig.cancelar?.('cp-1');

    expect(financeiroApi.contasPagar.estornar).toHaveBeenCalledWith('cp-1');
    expect(financeiroApi.contasPagar.cancelar).toHaveBeenCalledWith('cp-1');
  });

  it('keeps recurring action delegates wired for receivable config', async () => {
    vi.mocked(financeiroApi.contasReceber.alterarFuturas).mockResolvedValue({ id: 'cr-1' } as never);
    vi.mocked(financeiroApi.contasReceber.liquidar).mockResolvedValue({ id: 'cr-1' } as never);

    const values = formValues();
    await contasReceberModuleConfig.alterarFuturas?.('cr-1', values);
    await contasReceberModuleConfig.estornar?.('cr-1');
    await contasReceberModuleConfig.cancelar?.('cr-1');
    await contasReceberModuleConfig.liquidar?.('cr-1', {
      valorLiquidacao: 90,
      dataLiquidacao: '2026-07-15',
      contaBancariaId: 'banco-1',
      formaPagamentoId: 'forma-1',
      atualizarValorConta: true,
      atualizarRecorrencia: false,
      cancelarValorRestante: false
    });

    expect(financeiroApi.contasReceber.alterarFuturas).toHaveBeenCalledWith('cr-1', expect.any(Object));
    expect(financeiroApi.contasReceber.estornar).toHaveBeenCalledWith('cr-1');
    expect(financeiroApi.contasReceber.cancelar).toHaveBeenCalledWith('cr-1');
    expect(financeiroApi.contasReceber.liquidar).toHaveBeenCalledWith('cr-1', expect.objectContaining({ valorLiquidacao: 90 }));
  });

  describe('liquidacao dividida em meios de pagamento (API-02)', () => {
    const base = {
      valorLiquidacao: 1000,
      dataLiquidacao: '2026-07-15',
      contaBancariaId: 'banco-a',
      formaPagamentoId: 'forma-1',
      atualizarValorConta: false,
      atualizarRecorrencia: false,
      cancelarValorRestante: false
    };
    const modulos = [
      ['contas a pagar', contasPagarModuleConfig, () => financeiroApi.contasPagar.liquidar],
      ['contas a receber', contasReceberModuleConfig, () => financeiroApi.contasReceber.liquidar]
    ] as const;

    it.each(modulos)('envia meiosPagamento quando ha 2 meios (%s)', async (_nome, config, api) => {
      await config.liquidar?.('c-1', {
        ...base,
        meiosPagamento: [
          { contaBancariaId: 'banco-a', formaPagamentoId: 'forma-1', valor: 600 },
          { contaBancariaId: 'banco-b', formaPagamentoId: 'forma-2', valor: 400 }
        ]
      });

      expect(api()).toHaveBeenCalledWith('c-1', {
        ...base,
        meiosPagamento: [
          { contaBancariaId: 'banco-a', formaPagamentoId: 'forma-1', valor: 600 },
          { contaBancariaId: 'banco-b', formaPagamentoId: 'forma-2', valor: 400 }
        ]
      });
    });

    it.each(modulos)('omite formaPagamentoId vazio no topo (%s)', async (_nome, config, api) => {
      await config.liquidar?.('c-1', { ...base, formaPagamentoId: '' });

      expect(vi.mocked(api()).mock.calls[0][1]).not.toHaveProperty('formaPagamentoId');
    });

    it.each(modulos)('nao envia meiosPagamento quando ha um unico meio (%s)', async (_nome, config, api) => {
      await config.liquidar?.('c-1', {
        ...base,
        meiosPagamento: [{ contaBancariaId: 'banco-a', formaPagamentoId: 'forma-1', valor: 1000 }]
      });
      await config.liquidar?.('c-1', { ...base, meiosPagamento: [] });

      expect(api()).toHaveBeenNthCalledWith(1, 'c-1', base);
      expect(api()).toHaveBeenNthCalledWith(2, 'c-1', base);
      expect(vi.mocked(api()).mock.calls[0][1]).not.toHaveProperty('meiosPagamento');
    });

    it('omite formaPagamentoId vazio de cada meio', async () => {
      await contasPagarModuleConfig.liquidar?.('c-1', {
        ...base,
        meiosPagamento: [
          { contaBancariaId: 'banco-a', formaPagamentoId: '', valor: 600 },
          { contaBancariaId: 'banco-b', formaPagamentoId: 'forma-2', valor: 400 }
        ]
      });

      const payload = vi.mocked(financeiroApi.contasPagar.liquidar).mock.calls[0][1];
      expect(payload.meiosPagamento).toEqual([
        { contaBancariaId: 'banco-a', valor: 600 },
        { contaBancariaId: 'banco-b', formaPagamentoId: 'forma-2', valor: 400 }
      ]);
      expect(payload.meiosPagamento?.[0]).not.toHaveProperty('formaPagamentoId');
    });

    it('usa a primeira conta da lista como contaBancariaId do topo', async () => {
      await contasReceberModuleConfig.liquidar?.('c-1', {
        ...base,
        contaBancariaId: 'banco-x',
        meiosPagamento: [
          { contaBancariaId: 'banco-a', formaPagamentoId: '', valor: 600 },
          { contaBancariaId: 'banco-b', formaPagamentoId: '', valor: 400 }
        ]
      });

      expect(financeiroApi.contasReceber.liquidar).toHaveBeenCalledWith(
        'c-1',
        expect.objectContaining({ contaBancariaId: 'banco-a' })
      );
    });

    it('arredonda os valores a 2 casas e fecha a soma em centavos', async () => {
      await contasPagarModuleConfig.liquidar?.('c-1', {
        ...base,
        valorLiquidacao: 0.1 + 0.2,
        meiosPagamento: [
          { contaBancariaId: 'banco-a', formaPagamentoId: '', valor: 0.1 },
          { contaBancariaId: 'banco-b', formaPagamentoId: '', valor: 0.2 }
        ]
      });

      const payload = vi.mocked(financeiroApi.contasPagar.liquidar).mock.calls[0][1];
      expect(payload.valorLiquidacao).toBe(0.3);
      expect(payload.meiosPagamento?.map((m) => m.valor)).toEqual([0.1, 0.2]);
    });

    it.each(modulos)('bloqueia quando a soma dos meios nao fecha com o valor (%s)', async (_nome, config, api) => {
      await expect(
        config.liquidar?.('c-1', {
          ...base,
          meiosPagamento: [
            { contaBancariaId: 'banco-a', formaPagamentoId: '', valor: 600 },
            { contaBancariaId: 'banco-b', formaPagamentoId: '', valor: 399.99 }
          ]
        })
      ).rejects.toThrow(/soma dos meios de pagamento/i);
      expect(api()).not.toHaveBeenCalled();
    });

    it('bloqueia meio sem conta bancaria ou com valor zerado', async () => {
      await expect(
        contasPagarModuleConfig.liquidar?.('c-1', {
          ...base,
          meiosPagamento: [
            { contaBancariaId: 'banco-a', formaPagamentoId: '', valor: 1000 },
            { contaBancariaId: '', formaPagamentoId: '', valor: 0 }
          ]
        })
      ).rejects.toThrow(/cada meio de pagamento/i);
      expect(financeiroApi.contasPagar.liquidar).not.toHaveBeenCalled();
    });
  });

  it('inclui pagadoresAdicionaisIds quando ha multiplos responsaveis sem valores customizados', async () => {
    const values = formValues({ responsaveisAdicionaisIds: ['resp-2'], responsaveisValores: [] });

    await contasPagarModuleConfig.create(values);
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadoresAdicionaisIds: ['resp-1', 'resp-2'] })
    );
    expect(financeiroApi.contasPagar.criar).not.toHaveBeenCalledWith(
      expect.objectContaining({ valoresPorPagador: expect.anything() })
    );

    await contasReceberModuleConfig.create(values);
    expect(financeiroApi.contasReceber.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadoresAdicionaisIds: ['resp-1', 'resp-2'] })
    );
    expect(financeiroApi.contasReceber.criar).not.toHaveBeenCalledWith(
      expect.objectContaining({ valoresPorPagador: expect.anything() })
    );
  });

  it('inclui valoresPorPagador nas duas pontas quando array de valores bate com total de ids', async () => {
    const values = formValues({ responsaveisAdicionaisIds: ['resp-2'], responsaveisValores: [60, 40] });

    await contasPagarModuleConfig.create(values);
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadoresAdicionaisIds: ['resp-1', 'resp-2'], valoresPorPagador: [60, 40] })
    );

    await contasReceberModuleConfig.create(values);
    expect(financeiroApi.contasReceber.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadoresAdicionaisIds: ['resp-1', 'resp-2'], valoresPorPagador: [60, 40] })
    );
  });

  it('envia modoDivisao escolhido junto com a lista completa de pessoas', async () => {
    const values = formValues({ responsaveisAdicionaisIds: ['resp-2'], responsaveisValores: [60, 40], modoDivisao: 'ContaUnica' });

    await contasPagarModuleConfig.create(values);
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadorId: 'resp-1', pagadoresAdicionaisIds: ['resp-1', 'resp-2'], valoresPorPagador: [60, 40], modoDivisao: 'ContaUnica' })
    );

    await contasReceberModuleConfig.create({ ...values, modoDivisao: 'ContaPorPessoa' });
    expect(financeiroApi.contasReceber.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadoresAdicionaisIds: ['resp-1', 'resp-2'], modoDivisao: 'ContaPorPessoa' })
    );
  });

  it('não envia modoDivisao com uma pessoa só', async () => {
    await contasPagarModuleConfig.create(formValues({ modoDivisao: 'ContaUnica' }));
    const payload = vi.mocked(financeiroApi.contasPagar.criar).mock.calls.at(-1)?.[0];
    expect(payload).not.toHaveProperty('modoDivisao');
    expect(payload).not.toHaveProperty('pagadoresAdicionaisIds');
  });

  it('na atualização de conta única envia as cotas em participantes', async () => {
    vi.mocked(financeiroApi.contasReceber.atualizar).mockResolvedValue({ id: 'cr-1' } as never);
    const values = formValues({ responsaveisAdicionaisIds: ['resp-2'], responsaveisValores: [70, 30], modoDivisao: 'ContaUnica' });

    await contasPagarModuleConfig.update('cp-1', values);
    const pagar = vi.mocked(financeiroApi.contasPagar.atualizar).mock.calls.at(-1)?.[1];
    expect(pagar).toEqual(expect.objectContaining({ pagadorId: 'resp-1', participantes: [{ pessoaId: 'resp-1', valor: 70 }, { pessoaId: 'resp-2', valor: 30 }] }));
    expect(pagar).not.toHaveProperty('pagadoresAdicionaisIds');

    await contasReceberModuleConfig.update('cr-1', { ...values, responsaveisAdicionaisIds: [], responsaveisValores: [] });
    expect(vi.mocked(financeiroApi.contasReceber.atualizar).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ participantes: [] }));
  });

  it('carrega participantes de conta única para edição (principal primeiro)', () => {
    expect(
      contasPagarModuleConfig.toFormValues({
        ...detailBase,
        recebedorId: 'pessoa-1',
        pagadorId: 'p-b',
        participantes: [
          { pessoaId: 'p-a', nome: 'Ana', valor: 40, percentual: 40 },
          { pessoaId: 'p-b', nome: 'Bia', valor: 60, percentual: 60 }
        ]
      } as never)
    ).toEqual(
      expect.objectContaining({ responsavelId: 'p-b', responsaveisAdicionaisIds: ['p-a'], responsaveisValores: [60, 40], modoDivisao: 'ContaUnica' })
    );
    expect(
      contasPagarModuleConfig.toFormValues({ ...detailBase, recebedorId: 'pessoa-1', pagadorId: 'p-b', participantes: [] } as never)
    ).toEqual(expect.objectContaining({ responsavelId: 'p-b', responsaveisAdicionaisIds: [], modoDivisao: '' }));
  });

  it('loads rateio options typed as Receita from receivable config', async () => {
    await expect(contasReceberModuleConfig.loadRateioOptions()).resolves.toEqual([
      expect.objectContaining({ value: 'g2', displayText: 'Receita', displayHint: '2.1', label: '2.1 - Receita' })
    ]);
    expect(cadastrosApi.contasGerenciais.listar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'Receita', ativo: true })
    );
  });
});
