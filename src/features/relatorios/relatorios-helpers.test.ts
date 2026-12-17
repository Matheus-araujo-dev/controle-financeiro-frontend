import {
  buildAlertas,
  buildExportDefinition,
  buildInadimplenciaRows,
  buildLancamentosRows,
  emptyPaged,
  exportarPdf,
  getCurrentReferenceMonth,
  getMonthRange,
  getRecorrenciaTipoLabel
} from './relatorios-helpers';
import type { ReportKey, ReportState } from './relatorios-config';

const referenceMonth = '2026-06';

function reportData(): ReportState {
  return {
    cartoes: [
      {
        id: 'card-1',
        nome: 'Nubank',
        numeroFinal: '1234',
        bandeira: 'Mastercard',
        limiteEfetivo: 5000,
        limiteComprometido: 900,
        limiteDisponivel: 4100,
        ativo: true
      } as never
    ],
    resumo: {
      saldoAtual: 0,
      totalAPagar: 0,
      totalAReceber: 0,
      saldoProjetado: 0,
      riscoSaldoNegativo: false,
      contasVencidas: [
        {
          id: 'cv-1',
          descricao: 'Aluguel',
          pessoaNome: 'Imobiliaria',
          dataVencimento: '2026-06-10',
          statusNome: 'Vencida',
          valor: 1200
        }
      ],
      contasAVencer: [],
      movimentacoesRecentes: [
        {
          id: 'mov-1',
          dataMovimentacao: '2026-06-12',
          tipo: 'ContaPagar',
          natureza: 'Debito',
          observacao: null,
          valor: 50
        }
      ]
    } as never,
    responsaveis: {
      itens: [
        {
          responsavelNome: 'Maria',
          totalDespesas: 100,
          totalDespesasCartao: 30,
          totalReceitas: 200,
          saldoLiquido: 100,
          quantidadeLancamentos: 3
        }
      ]
    } as never,
    contasGerenciais: {
      itens: [
        {
          codigo: null,
          descricao: 'Alimentacao',
          tipo: 'Despesa',
          valorTotal: 80,
          quantidadeLancamentos: 2,
          ultimaDataLancamento: '2026-06-11'
        }
      ]
    } as never,
    fluxoCaixa: {
      itens: [
        {
          data: '2026-06-01',
          saldoInicial: 1000,
          entradasPrevistas: 200,
          saidasPrevistas: 150,
          saldoFinalPrevisto: 1050,
          riscoSaldoNegativo: true
        },
        {
          data: '2026-06-02',
          saldoInicial: 1050,
          entradasPrevistas: 0,
          saidasPrevistas: 10,
          saldoFinalPrevisto: 1040,
          riscoSaldoNegativo: false
        }
      ]
    } as never,
    previsoes: {
      itens: [
        {
          data: '2026-06-03',
          origem: 'Recorrencia',
          status: 'Previsto',
          tipoMovimentacao: 'Saida',
          quantidadeItens: 1,
          valorTotal: 99
        }
      ]
    } as never,
    inadimplencia: {
      mesReferencia: '2026-06',
      dataReferencia: '2026-06-21',
      quantidade: 2,
      valorTotal: 800,
      maiorAtrasoDias: 20,
      faixas: [],
      itens: [
        { id: 'pagar-1', tipo: 'pagar', descricao: 'Boleto', pessoa: 'Fornecedor', dataVencimento: '2026-06-01', valor: 300, statusNome: 'Vencida', diasAtraso: 20, faixa: '16 a 30 dias' },
        { id: 'receber-1', tipo: 'receber', descricao: 'Cliente', pessoa: 'Cliente A', dataVencimento: '2026-06-15', valor: 500, statusNome: 'Vencida', diasAtraso: 6, faixa: 'Até 7 dias' }
      ]
    },
    faturas: {
      items: [
        {
          cartaoNome: 'Visa',
          competencia: '2026-06',
          dataFechamento: '2026-06-20',
          dataVencimento: '2026-06-28',
          statusNome: 'Aberta',
          quantidadeItens: 4,
          valorTotal: 700
        }
      ]
    } as never,
    recorrencias: {
      items: [
        {
          contaOrigemTipo: 'ContaPagar',
          descricao: 'Internet',
          pessoaNome: 'Operadora',
          pagadorNome: null,
          valorLiquido: 120,
          dataInicio: '2026-01-01',
          dataFim: null,
          diaOrdemMensal: 10,
          ativa: false
        }
      ]
    } as never,
    compras: {
      items: [
        {
          titulo: 'Notebook',
          pagadorNome: 'Joao',
          contaGerencialDescricao: 'Equipamentos',
          prioridade: 'Alta',
          status: 'Planejada',
          dataDesejada: null,
          parcelavel: true,
          quantidadeParcelasDesejada: null,
          valorEstimado: 3500,
          link: null
        }
      ]
    } as never,
    contasPagarLancamentos: {
      items: [
        {
          id: 'pl-1',
          descricao: 'Aluguel',
          recebedorNome: 'Imobiliária',
          pagadorNome: 'Maria',
          dataEmissao: '2026-06-01',
          dataVencimento: '2026-06-10',
          dataLiquidacao: null,
          formaPagamentoNome: 'Boleto',
          valorLiquido: 1200,
          statusNome: 'Vencida',
          statusCodigo: 'VENCIDA',
          quantidadeParcelas: 1,
          numeroParcela: 1,
          grupoParcelamentoId: null
        }
      ]
    } as never,
    contasReceberLancamentos: {
      items: [
        {
          id: 'rl-1',
          descricao: 'Honorários',
          pagadorNome: 'Cliente XYZ',
          recebedorNome: null,
          dataEmissao: '2026-06-05',
          dataVencimento: '2026-06-20',
          dataLiquidacao: '2026-06-20',
          formaPagamentoNome: 'Transferência',
          valorLiquido: 800,
          statusNome: 'Liquidada',
          statusCodigo: 'LIQUIDADA',
          quantidadeParcelas: 3,
          numeroParcela: 1,
          grupoParcelamentoId: 'grp-r1'
        },
        {
          id: 'rl-2',
          descricao: 'Honorários',
          pagadorNome: 'Cliente XYZ',
          recebedorNome: null,
          dataEmissao: '2026-06-05',
          dataVencimento: '2026-07-20',
          dataLiquidacao: null,
          formaPagamentoNome: 'Transferência',
          valorLiquido: 800,
          statusNome: 'Futuro',
          statusCodigo: 'FUTURO',
          quantidadeParcelas: 3,
          numeroParcela: 2,
          grupoParcelamentoId: 'grp-r1'
        }
      ]
    } as never
  };
}

describe('relatorios helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-21T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('usa o mês de Brasília como referência na virada do mês (BUG-01)', () => {
    // 31/12 às 23h30 em Brasília já é 01/01 em UTC.
    vi.setSystemTime(new Date('2027-01-01T02:30:00Z'));
    expect(getCurrentReferenceMonth()).toBe('2026-12');
    expect(getMonthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('builds date helpers, empty pages and overdue buckets', () => {
    expect(getCurrentReferenceMonth()).toBe('2026-06');
    expect(getMonthRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(emptyPaged({ total: 1 })).toEqual({
      items: [],
      page: 1,
      pageSize: 250,
      totalItems: 0,
      totalPages: 0,
      summary: { total: 1 }
    });
    expect(getRecorrenciaTipoLabel('ContaPagar')).toBe('A pagar');
    expect(getRecorrenciaTipoLabel('ContaReceber')).toBe('A receber');
  });

  it('inadimplência mostra dias de atraso e faixa calculados no backend, na ordem da API', () => {
    const rows = buildInadimplenciaRows(reportData());

    expect(rows.map((row) => row.id)).toEqual(['pagar-1', 'receber-1']);
    expect(rows[0]).toEqual(expect.objectContaining({ tipo: 'A pagar', dias: 20, faixa: '16 a 30 dias' }));
    expect(rows[1]).toEqual(expect.objectContaining({ tipo: 'A receber', dias: 6, faixa: 'Até 7 dias' }));
  });

  it.each<ReportKey>([
    'responsaveis',
    'contas-gerenciais',
    'fluxo-caixa',
    'previsoes',
    'inadimplencia',
    'faturas',
    'recorrencias',
    'compras',
    'geral',
    'cartoes',
    'lancamentos'
  ])('builds export definition for %s', (reportKey) => {
    const definition = buildExportDefinition(reportKey, referenceMonth, reportData());

    expect(definition.filename).toContain(referenceMonth);
    expect(definition.sheets.length).toBeGreaterThan(0);
    expect(definition.sheets[0].filters).toEqual([['Mês de referência', referenceMonth]]);
    expect(definition.sheets[0].rows.length).toBeGreaterThan(0);
  });

  it('uses empty arrays when report data is not loaded yet', () => {
    expect(buildExportDefinition('responsaveis', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('contas-gerenciais', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('fluxo-caixa', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('previsoes', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('inadimplencia', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('faturas', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('recorrencias', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('compras', referenceMonth, {}).sheets[0].rows).toEqual([]);
    expect(buildExportDefinition('geral', referenceMonth, {}).sheets.flatMap((sheet) => sheet.rows)).toEqual([]);
  });

  it('registra na planilha os filtros ativos além do mês (BUG-23)', () => {
    const definition = buildExportDefinition('faturas', referenceMonth, reportData(), [['Cartão', 'Nubank (1234)'], ['Status', 'Pagas']]);
    expect(definition.sheets[0].filters).toEqual([['Mês de referência', referenceMonth], ['Cartão', 'Nubank (1234)'], ['Status', 'Pagas']]);
  });

  it('comparativo registra o período consultado, não o mês de referência (BUG-23)', () => {
    const definition = buildExportDefinition('comparativo', referenceMonth, { comparativo: { itens: [] } as never }, [['Período', 'Últimos 6 meses']]);
    expect(definition.sheets[0].filters).toEqual([['Período', 'Últimos 6 meses']]);
  });

  it('Análises tem planilha própria com as despesas por categoria (BUG-23)', () => {
    const definition = buildExportDefinition('analises', referenceMonth, {
      contasGerenciais: {
        totalReceitas: 3000,
        totalDespesas: 400,
        saldo: 2600,
        itens: [
          { contaGerencialId: 'a', descricao: 'Mercado', tipo: 'Despesa', valorTotal: 100 },
          { contaGerencialId: 'b', descricao: 'Aluguel', tipo: 'Despesa', valorTotal: 300 },
          { contaGerencialId: 'c', descricao: 'Salário', tipo: 'Receita', valorTotal: 3000 }
        ]
      } as never
    });
    expect(definition.filename).toBe(`relatorio-analises-${referenceMonth}`);
    expect(definition.sheets[0].rows.slice(0, 2)).toEqual([
      { Categoria: 'Aluguel', Valor: 300, 'Participação (%)': 75 },
      { Categoria: 'Mercado', Valor: 100, 'Participação (%)': 25 }
    ]);
    expect(definition.sheets[0].rows.at(-1)).toEqual({ Categoria: 'Resultado', Valor: 2600, 'Participação (%)': '' });
  });

  it('Lançamentos: uma linha por parcela e responsável da conta a receber é o recebedor (BUG-22/24)', () => {
    const parcela = (numeroParcela: number) => ({
      id: `p${numeroParcela}`, descricao: 'TV', recebedorNome: 'Loja', pagadorNome: 'Ana', dataEmissao: '2026-06-01',
      dataVencimento: `2026-0${6 + numeroParcela}-10`, dataLiquidacao: null, formaPagamentoNome: 'Cartão', valorLiquido: 100,
      statusNome: 'Pendente', statusCodigo: 'PENDENTE', quantidadeParcelas: 3, numeroParcela, grupoParcelamentoId: 'g1'
    });
    const rows = buildLancamentosRows({
      contasPagarLancamentos: { items: [parcela(1), parcela(2), parcela(3)] } as never,
      contasReceberLancamentos: { items: [{
        id: 'r1', descricao: 'Consultoria', pagadorNome: 'Cliente A', recebedorNome: 'Maria', dataEmissao: '2026-06-02',
        dataVencimento: '2026-06-20', dataLiquidacao: null, formaPagamentoNome: 'Pix', valorLiquido: 500,
        statusNome: 'Pendente', statusCodigo: 'PENDENTE', quantidadeParcelas: 1, numeroParcela: 1, grupoParcelamentoId: null
      }] } as never
    });
    expect(rows.filter((row) => row.descricao === 'TV').map((row) => row.parcela)).toEqual(['1/3', '2/3', '3/3']);
    expect(rows.find((row) => row.id === 'r1')).toEqual(expect.objectContaining({ pessoa: 'Cliente A', responsavelNome: 'Maria', parcela: '-' }));
    const excel = buildExportDefinition('lancamentos', referenceMonth, {
      contasPagarLancamentos: { items: [parcela(1), parcela(2), parcela(3)] } as never
    }).sheets[0].rows;
    expect(excel).toHaveLength(3);
    expect(excel.reduce((sum, row) => sum + Number(row.Valor), 0)).toBe(300);
  });

  it('delegates pdf export to browser print', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});

    exportarPdf();

    expect(print).toHaveBeenCalledTimes(1);
  });

  it.each<ReportKey>(['comparativo', 'dre', 'alertas'])(
    'builds export definition for %s',
    (reportKey) => {
      const definition = buildExportDefinition(reportKey, referenceMonth, {
        ...reportData(),
        comparativo: {
          itens: [
            { competenciaLabel: 'Mai/2026', receitas: 4000, despesas: 3000, saldo: 1000, variacaoReceitas: null, variacaoDespesas: null },
            { competenciaLabel: 'Jun/2026', receitas: 5000, despesas: 3200, saldo: 1800, variacaoReceitas: 25, variacaoDespesas: 6.7 }
          ]
        } as never
      });
      expect(definition.filename).toContain(referenceMonth);
      expect(definition.sheets.length).toBeGreaterThan(0);
    }
  );
});

describe('buildAlertas', () => {
  it('só formata os alertas calculados no backend (/relatorios/alertas-inteligentes)', () => {
    const alertas = buildAlertas({
      alertasInteligentes: {
        mesReferencia: '2026-06',
        itens: [
          { id: 'contas-vencidas', severidade: 'danger', titulo: '2 contas vencidas', descricao: 'Total em aberto', icone: 'warning', valor: 10, quantidade: 2 },
          { id: 'recorrencias-ativas', severidade: 'info', titulo: '1 despesa recorrente ativa', descricao: 'x', icone: 'sync', valor: 5, quantidade: 1 }
        ]
      }
    });
    expect(alertas).toEqual([
      { id: 'contas-vencidas', severity: 'danger', title: '2 contas vencidas', description: 'Total em aberto', icon: 'warning' },
      { id: 'recorrencias-ativas', severity: 'info', title: '1 despesa recorrente ativa', description: 'x', icon: 'sync' }
    ]);
  });

  it('sem dados carregados não mostra alerta', () => {
    expect(buildAlertas({})).toEqual([]);
  });
});
