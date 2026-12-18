import { AxiosError } from 'axios';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FinancialAccountFormPage } from './FinancialAccountFormPage';

vi.mock('../../services/http/agente-api', () => ({
  agenteApi: {
    categorizar: vi.fn().mockResolvedValue({ itens: [] })
  }
}));

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    contasPagar: { historico: vi.fn().mockResolvedValue([]), cancelar: vi.fn() },
    contasReceber: { historico: vi.fn().mockResolvedValue([]), cancelar: vi.fn() }
  }
}));

vi.mock('../../components/quick-launch/QuickLaunchButton', () => ({
  QuickLaunchModal: ({ initialValues }: { initialValues: unknown }) => (
    <div data-testid="reembolso-quick-launch">{JSON.stringify(initialValues)}</div>
  )
}));

import { agenteApi } from '../../services/http/agente-api';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return {
    ...actual,
    useNavigate: () => navigateMock
  };
});

const validValues = {
  origemCompraPlanejadaId: '',
  numeroDocumento: '',
  pessoaId: 'p1',
  responsavelId: 'p2',
  dataEmissao: '2026-04-04',
  dataVencimento: '2026-04-20',
  formaPagamentoId: 'f1',
  cartaoId: 'c1',
  contaBancariaId: 'cb1',
  dataLiquidacao: '2026-04-20',
  valorOriginal: 100,
  valorDesconto: 10,
  valorJuros: 5,
  valorMulta: 0,
  quantidadeParcelas: 1,
  descricao: 'Despesa de teste',
  observacao: 'Observação inicial',
  rateios: [{ contaGerencialId: 'cg1', valor: 95 }],
  ehRecorrente: true,
  recorrenciaTipoPeriodicidade: 'Mensal' as const,
  recorrenciaTipoDia: 'DiaFixo' as const,
  recorrenciaDiaOrdemMensal: 20,
  recorrenciaDataInicio: '',
  recorrenciaDataFim: '2026-08',
  recorrenciaPermiteEdicaoOcorrenciaIndividual: true,
  recorrenciaObservacao: 'Contrato mensal',
  dataCompra: '2026-04-04',
  responsaveisAdicionaisIds: [],
  responsaveisValores: []
};

function createConfig() {
  return {
    key: 'contas-pagar',
    tipo: 'pagar' as 'pagar' | 'receber',
    title: 'Contas a pagar',
    singularTitle: 'Conta a pagar',
    routeBase: '/contas-pagar',
    personLabel: 'Recebedor',
    defaultFilters: {},
    defaultValues: validValues,
    list: vi.fn(),
    detail: vi.fn().mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1'
    }),
    create: vi.fn().mockResolvedValue({ id: '1' }),
    update: vi.fn().mockResolvedValue({ id: '1' }),
    alterarFuturas: vi.fn().mockResolvedValue({ id: '1' }),
    liquidar: vi.fn().mockResolvedValue({ id: '1' }),
    cancelar: vi.fn().mockResolvedValue({ id: '1' }),
    resolveCreateDefaults: undefined,
    toFormValues: vi.fn().mockReturnValue(validValues),
    loadPessoaOptions: vi.fn().mockResolvedValue([
      { label: 'Fornecedor', value: 'p1' },
      { label: 'Membro', value: 'p2' }
    ]),
    loadResponsavelOptions: vi.fn().mockResolvedValue([
      { label: 'Membro', value: 'p2' }
    ]),
    loadFormaPagamentoOptions: vi.fn().mockResolvedValue([
      { label: 'Cartão corporativo', value: 'f1', ehCartao: true, baixarAutomaticamente: true }
    ]),
    loadContaBancariaOptions: vi.fn().mockResolvedValue([{ label: 'Conta principal', value: 'cb1' }]),
    loadCartaoOptions: vi.fn().mockResolvedValue([{ label: 'Visa final 4242', value: 'c1' }]),
    loadRateioOptions: vi.fn().mockResolvedValue([{ label: 'Despesas gerais', value: 'cg1' }])
  } as any;
}

function createQC() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

function renderWithRoute(initialEntry: string, path: string, config: ReturnType<typeof createConfig>) {
  return render(
    <QueryClientProvider client={createQC()}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={path} element={<FinancialAccountFormPage config={config} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('FinancialAccountFormPage', () => {
  beforeEach(() => {
    navigateMock.mockReset();
  });

  it('renders create mode with the expected financial sections', async () => {
    const config = createConfig();
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    expect(await screen.findByRole('heading', { name: /Informações do Título/i })).toBeInTheDocument();
    await waitFor(() => expect(config.loadPessoaOptions).toHaveBeenCalled());
    expect(screen.getByText(/Recorrência Automática/i)).toBeInTheDocument();
    expect(screen.getByText('Rateio por Centro de Custo')).toBeInTheDocument();
    expect(screen.getByText(/Detalhes e Observações/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('08/2026')).toBeInTheDocument();
    expect(screen.getByText(/05\/2026/)).toBeInTheDocument();
  }, 20000);

  it('loads create defaults from the planned purchase query parameter', async () => {
    const config = createConfig();
    config.resolveCreateDefaults = vi.fn().mockResolvedValue({
      ...validValues,
      origemCompraPlanejadaId: 'compra-1',
      descricao: 'Notebook planejado'
    });

    renderWithRoute('/contas-pagar/novo?origemCompraPlanejadaId=compra-1', '/contas-pagar/novo', config);

    expect(await screen.findByDisplayValue('Notebook planejado')).toBeInTheDocument();
    expect(screen.getByText(/compra planejada/i)).toBeInTheDocument();
    expect(config.resolveCreateDefaults).toHaveBeenCalled();
  }, 20000);

  it('loads detail and submits updates in edit mode', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({
      ...validValues,
      recorrenciaDataInicio: '2026-05-20'
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();
    expect(screen.getByDisplayValue('08/2026')).toBeInTheDocument();

    // Ensure forma de pagamento options are loaded so the card-sync effect
    // (dataVencimento = dataCompra) fires before we submit.
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));

    // Recurring entry: scope dialog appears — choose "only this occurrence"
    expect(await screen.findByText(/Atualizar lançamento recorrente/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Apenas esta' }));

    await waitFor(() =>
      expect(config.update).toHaveBeenCalledWith('123', {
        ...validValues,
        dataVencimento: '2026-04-04', // auto-synced from dataCompra (ehCartao)
        recorrenciaDataInicio: '2026-05-20'
      })
    );
  }, 30000);

  it('aberto pela fatura: "Atualizar lançamento" e "Descartar alterações" voltam para a fatura com os filtros', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false });
    const returnTo = '/faturas/f1?itensPagina=2&itensOrdem=valorLiquido&itensDirecao=Desc';
    render(
      <QueryClientProvider client={createQC()}>
        <MemoryRouter initialEntries={[{ pathname: '/contas-pagar/123', state: { returnTo } }]}>
          <Routes>
            <Route path="/contas-pagar/:id" element={<FinancialAccountFormPage config={config} />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Descartar alterações' }));
    expect(navigateMock).toHaveBeenCalledWith(returnTo);
    navigateMock.mockReset();

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));
    await waitFor(() => expect(config.update).toHaveBeenCalled());
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(returnTo));
    expect(navigateMock).not.toHaveBeenCalledWith('/contas-pagar');
  }, 30000);

  it('R2-FE-42: salvar com valor zerado mostra o motivo no campo e no resumo de validação', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false, valorOriginal: 0, rateios: [{ contaGerencialId: '', valor: 0 }] });
    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);
    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));

    const resumo = await screen.findByRole('alert');
    expect(resumo).toHaveTextContent('Informe um valor maior que zero');
    expect(resumo).toHaveTextContent('Conta gerencial obrigatória');
    // A mensagem também aparece junto do campo (além do resumo).
    expect(screen.getAllByText('Conta gerencial obrigatória').length).toBeGreaterThan(1);
    expect(screen.getAllByText('Informe um valor maior que zero').length).toBeGreaterThan(1);
    expect(config.update).not.toHaveBeenCalled();
  }, 30000);

  it('R2-FE-41: compra no cartão com emissão posterior à compra é salva (campos ocultos não travam)', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false, dataEmissao: '2026-04-20' });
    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);
    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));
    await waitFor(() => expect(config.update).toHaveBeenCalled());
  }, 30000);

  it('R2-FE-02: salvar invalida as consultas financeiras (listas, dashboard, extrato)', async () => {
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);
    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));

    await waitFor(() => expect(config.update).toHaveBeenCalled());
    await waitFor(() => {
      const roots = invalidate.mock.calls.map(([filters]) => (filters?.queryKey as unknown[] | undefined)?.[0]);
      expect(roots).toEqual(expect.arrayContaining(['contas-pagar', 'contas-receber', 'dashboard', 'movimentacoes']));
    });
    invalidate.mockRestore();
  }, 30000);

  it('calls alterarFuturas when Esta e as futuras is chosen in the scope dialog', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({
      ...validValues,
      recorrenciaDataInicio: '2026-05-20'
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();

    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));

    expect(await screen.findByText(/Atualizar lançamento recorrente/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Esta e as futuras' }));

    await waitFor(() =>
      expect(config.alterarFuturas).toHaveBeenCalledWith('123', {
        ...validValues,
        dataVencimento: '2026-04-04', // auto-synced from dataCompra (ehCartao)
        recorrenciaDataInicio: '2026-05-20'
      })
    );
  }, 30000);

  it('redirects to the saved detail when creating a card purchase', async () => {
    const config = createConfig();
    config.create.mockResolvedValue({
      id: '1',
      cartaoId: 'c1',
      competenciaFaturaCartao: '2026-05',
      dataFechamentoFaturaCartao: '2026-05-10',
      dataVencimentoFaturaCartao: '2026-05-20'
    });

    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    await waitFor(() => expect(config.create).toHaveBeenCalled());
    expect(navigateMock).toHaveBeenCalledWith('/contas-pagar/1');
  }, 20000);

  it('shows card invoice guidance on the detail page', async () => {
    const config = createConfig();
    config.detail.mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-05-20',
      contaBancariaId: null,
      cartaoId: 'c1',
      cartaoNome: 'Visa final 4242',
      formaPagamentoEhCartao: true,
      competenciaFaturaCartao: '2026-05',
      dataFechamentoFaturaCartao: '2026-05-10',
      dataVencimentoFaturaCartao: '2026-05-20'
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    // Eyebrow e competência agora são elementos separados no card redesenhado
    expect(await screen.findByText(/direcionado para fatura/i)).toBeInTheDocument();
    expect(screen.getByText('05/2026')).toBeInTheDocument();
    expect(screen.getByText('Visa final 4242')).toBeInTheDocument();
    expect(screen.getByText('10/05/2026')).toBeInTheDocument();
    expect(screen.getByText('20/05/2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir fatura prevista/i })).toHaveAttribute(
      'href',
      '/faturas?cartaoId=c1&competencia=2026-05&origem=conta-cartao'
    );
  }, 30000);

  it('does not render liquidation action inside the edit form', async () => {
    const config = createConfig();
    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Liquidar' })).not.toBeInTheDocument();
  }, 30000);

  it('hides "Já liquidada?" toggle when payment method is a card', async () => {
    const config = createConfig();
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());
    // f1 is a card (ehCartao: true) — o toggle "Já liquidada?" não deve aparecer
    expect(screen.queryByRole('switch', { name: /liquidada/i })).not.toBeInTheDocument();
  }, 20000);

  it('shows parcelamento mode toggle when parcelas > 1', async () => {
    const config = createConfig();
    // ehRecorrente must be false so normalizeRecurringFormValues does not reset quantidadeParcelas to 1
    config.defaultValues = { ...validValues, ehRecorrente: false, quantidadeParcelas: 3, valorOriginal: 300 };
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadPessoaOptions).toHaveBeenCalled());
    expect(await screen.findByTitle('Total ÷ 3x')).toBeInTheDocument();
    expect(screen.getByTitle('Parcela × 3x')).toBeInTheDocument();
  }, 20000);

  it('auto-fills membro from conta gerencial responsavelPadraoId', async () => {
    const config = createConfig();
    config.loadRateioOptions = vi.fn().mockResolvedValue([
      { label: 'Despesas gerais', value: 'cg1', responsavelPadraoId: 'p3' }
    ]);
    config.loadResponsavelOptions = vi.fn().mockResolvedValue([
      { label: 'Membro', value: 'p2' },
      { label: 'Gerente', value: 'p3' }
    ]);
    // Start with no responsavelId so auto-fill can apply
    config.defaultValues = { ...validValues, responsavelId: '', rateios: [{ contaGerencialId: 'cg1', valor: 95 }] };
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadRateioOptions).toHaveBeenCalled());
    // After options load, the auto-filled membro appears as a chip with a remove button
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Remover Gerente/i })).toBeInTheDocument();
    });
  }, 20000);

  it('applies server validation errors to the form', async () => {
    const config = createConfig();
    config.create.mockRejectedValue(
      new AxiosError('Bad request', '400', undefined, undefined, {
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Erro',
          errors: {
            Descricao: ['Descrição obrigatória.']
          },
          traceId: 'trace-id'
        },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never
      })
    );

    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    await waitFor(() => expect(config.create).toHaveBeenCalled());
    expect((await screen.findAllByText('Descrição obrigatória.')).length).toBeGreaterThan(0);
    expect(navigateMock).not.toHaveBeenCalled();
  }, 20000);

  it('erro do servidor em campo que o formulário não exibe aparece no resumo (BUG-41)', async () => {
    const config = createConfig();
    config.create.mockRejectedValue(
      new AxiosError('Bad request', '400', undefined, undefined, {
        data: { code: 'VALIDATION_ERROR', message: 'Erro', errors: { CampoInterno: ['Campo interno inválido.'] }, traceId: 't' },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never
      })
    );

    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);
    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    await waitFor(() => expect(config.create).toHaveBeenCalled());
    expect((await screen.findAllByText(/Campo interno inválido\./)).length).toBeGreaterThan(0);
  }, 20000);

  it('conta já liquidada sem conta bancária: barra antes da API e mostra o erro no campo e no resumo', async () => {
    const config = createConfig();
    config.defaultValues = { ...validValues, formaPagamentoId: 'f2', cartaoId: '', contaBancariaId: '', ehRecorrente: false, recorrenciaDataFim: '' };
    config.loadFormaPagamentoOptions.mockResolvedValue([{ label: 'Pix', value: 'f2', ehCartao: false, baixarAutomaticamente: false }]);
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);
    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    expect((await screen.findAllByText(/Informe a conta bancária da liquidação/)).length).toBeGreaterThan(1);
    expect(config.create).not.toHaveBeenCalled();
  }, 20000);

  it('erro de campo vindo da API (ex.: conta obrigatória) sempre aparece também no resumo junto do botão', async () => {
    const config = createConfig();
    config.create.mockRejectedValue(
      new AxiosError('Bad request', '400', undefined, undefined, {
        data: { title: 'One or more validation errors occurred.', status: 400, errors: { ContaBancariaId: ['A conta é obrigatória.'] } } as never,
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never
      })
    );
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);
    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    await waitFor(() => expect(config.create).toHaveBeenCalled());
    expect((await screen.findAllByText(/Revise os campos destacados\. A conta é obrigatória\./)).length).toBeGreaterThan(0);
  }, 20000);

  it('falha em uma lista de opções não esvazia as demais e mostra aviso (BUG-41)', async () => {
    const config = createConfig();
    config.loadCartaoOptions = vi.fn().mockRejectedValue(new Error('offline'));

    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    expect(await screen.findByRole('alert')).toHaveTextContent('Algumas listas de opções não puderam ser carregadas');
    expect(config.loadFormaPagamentoOptions).toHaveBeenCalled();
  }, 20000);

  it('blocks editing actions and shows warning when fatura is fechada', async () => {
    const config = createConfig();
    config.detail.mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1',
      cartaoId: 'c1',
      statusFaturaCartao: 'FECHADA'
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByText(/Edição e estorno bloqueados/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancelar Título/i })).not.toBeInTheDocument();
  }, 20000);

  it('conta liquidada: só a categoria fica editável e salva pelo caminho da categoria', async () => {
    const config = createConfig();
    config.alterarCategoria = vi.fn().mockResolvedValue({ id: '123' });
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false });
    config.loadRateioOptions.mockResolvedValue([
      { label: 'Despesas gerais', value: 'cg1' },
      { label: 'Lazer', value: 'cg2' }
    ]);
    config.detail.mockResolvedValue({
      statusCodigo: 'LIQUIDADA',
      dataLiquidacao: '2026-04-20',
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1'
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByDisplayValue('Despesa de teste')).toBeDisabled();
    const categoria = screen.getByRole('combobox', { name: 'Categoria' });
    expect(categoria).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));

    await waitFor(() => expect(config.alterarCategoria).toHaveBeenCalledWith('123', expect.objectContaining({ rateios: validValues.rateios })));
    expect(config.update).not.toHaveBeenCalled();
  }, 20000);

  it('item de fatura fechada: o campo categoria continua editável', async () => {
    const config = createConfig();
    config.alterarCategoria = vi.fn().mockResolvedValue({ id: '123' });
    config.detail.mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1',
      cartaoId: 'c1',
      statusFaturaCartao: 'PAGA'
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByText(/a categoria ainda pode ser corrigida/i)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Categoria' })).not.toBeDisabled();
  }, 20000);

  it('buildAlterarCategoriaPayload: rateio de uma linha fecha o valor líquido', async () => {
    const { buildAlterarCategoriaPayload } = await import('./module-config');
    expect(buildAlterarCategoriaPayload({ ...validValues, rateios: [{ contaGerencialId: 'cg2', valor: 0 }] } as any))
      .toEqual({ rateios: [{ contaGerencialId: 'cg2', valor: 95 }] });
    expect(buildAlterarCategoriaPayload({ ...validValues, rateios: [{ contaGerencialId: 'cg1', valor: 50 }, { contaGerencialId: 'cg2', valor: 45 }] } as any).rateios)
      .toHaveLength(2);
  });

  it('shows fatura-indisponivel dialog when create throws FATURA_INDISPONIVEL error', async () => {
    const config = createConfig();
    config.create.mockRejectedValue(
      new AxiosError('Unprocessable', '422', undefined, undefined, {
        data: {
          code: 'FATURA_INDISPONIVEL',
          message: 'A fatura de 07/2026 já está fechada. Deseja incluí-la na próxima fatura?'
        },
        status: 422,
        statusText: 'Unprocessable Entity',
        headers: {},
        config: {} as never
      })
    );

    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    await waitFor(() => expect(config.create).toHaveBeenCalled());
    expect(await screen.findByText('Fatura fechada ou liquidada')).toBeInTheDocument();
    expect(screen.getByText(/07\/2026/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(screen.queryByText('Fatura fechada ou liquidada')).not.toBeInTheDocument());
  }, 20000);

  it('shows conta vinculada card when detail includes contaVinculada', async () => {
    const config = createConfig();
    config.detail.mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1',
      contaVinculada: {
        id: 'vinc-1',
        tipo: 'Receber',
        descricao: 'Reembolso serviço',
        valorLiquido: 95,
        statusCodigo: 'PENDENTE',
        statusNome: 'Pendente',
        dataVencimento: '2026-04-20'
      }
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByText('Conta Vinculada')).toBeInTheDocument();
    expect(screen.getByText('Reembolso serviço')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver conta vinculada' })).toBeInTheDocument();
  }, 20000);

  const detalheComVinculada = {
    statusCodigo: 'PENDENTE',
    dataLiquidacao: null,
    dataVencimento: '2026-04-20',
    contaBancariaId: 'cb1',
    contaVinculada: {
      id: 'vinc-1',
      tipo: 'Receber',
      descricao: 'Reembolso serviço',
      valorLiquido: 95,
      statusCodigo: 'PENDENTE',
      statusNome: 'Pendente',
      dataVencimento: '2026-04-20'
    }
  };

  async function alterarDescricaoESalvar(config: ReturnType<typeof createConfig>) {
    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);
    const descricaoInput = await screen.findByDisplayValue('Descrição original');
    fireEvent.change(descricaoInput, { target: { value: 'Descrição alterada' } });
    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar lançamento' }));
    expect(await screen.findByText('Aplicar também à conta vinculada?')).toBeInTheDocument();
  }

  it('pergunta antes de salvar e propaga numa chamada só com propagarParaVinculada (ARQ-02)', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false, descricao: 'Descrição original' });
    config.detail.mockResolvedValue(detalheComVinculada);

    await alterarDescricaoESalvar(config);
    // Nada foi salvo antes da escolha.
    expect(config.update).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar nas duas' }));

    await waitFor(() => expect(config.update).toHaveBeenCalledWith('123', expect.objectContaining({ descricao: 'Descrição alterada' }), { propagarParaVinculada: true }));
    expect(config.update).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/contas-pagar'));
  }, 30000);

  it('"Só este lançamento" salva sem propagar', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false, descricao: 'Descrição original' });
    config.detail.mockResolvedValue(detalheComVinculada);

    await alterarDescricaoESalvar(config);
    fireEvent.click(screen.getByRole('button', { name: 'Só este lançamento' }));

    await waitFor(() => expect(config.update).toHaveBeenCalledWith('123', expect.objectContaining({ descricao: 'Descrição alterada' })));
    expect(config.update.mock.calls[0][2]).toBeUndefined();
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/contas-pagar'));
  }, 30000);

  it('se a propagação falha, nada foi salvo e o diálogo mostra o motivo', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false, descricao: 'Descrição original' });
    config.detail.mockResolvedValue(detalheComVinculada);
    config.update.mockRejectedValueOnce(new Error('A conta vinculada já foi liquidada.'));

    await alterarDescricaoESalvar(config);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nas duas' }));

    expect(await screen.findByText(/Nada foi salvo: A conta vinculada já foi liquidada\./)).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalledWith('/contas-pagar');
  }, 30000);

  it('shows Sem recorrência and hides recurrence fields when ehRecorrente is false', async () => {
    const config = createConfig();
    config.defaultValues = { ...validValues, ehRecorrente: false };
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadPessoaOptions).toHaveBeenCalled());
    expect(screen.getByText('Sem recorrência')).toBeInTheDocument();
    expect(screen.queryByText('Início da Série')).not.toBeInTheDocument();
    expect(screen.queryByText('Observação da Recorrência')).not.toBeInTheDocument();
  }, 20000);

  it('switches to parcela mode and shows Valor Parcela label', async () => {
    const config = createConfig();
    config.defaultValues = { ...validValues, ehRecorrente: false, quantidadeParcelas: 3, valorOriginal: 300 };
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await screen.findByTitle('Parcela × 3x');
    fireEvent.click(screen.getByTitle('Parcela × 3x'));

    expect(screen.getByText('Valor Parcela')).toBeInTheDocument();
    expect(screen.getByText(/Total:/)).toBeInTheDocument();
  }, 30000);

  it('shows Já recebida? toggle when config key is contas-receber', async () => {
    const config = createConfig();
    (config as never as Record<string, unknown>).key = 'contas-receber';
    config.tipo = 'receber';
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Pix', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    renderWithRoute('/contas-receber/novo', '/contas-receber/novo', config);

    await waitFor(() => expect(config.loadPessoaOptions).toHaveBeenCalled());
    expect(screen.getByText('Já recebida?')).toBeInTheDocument();
  }, 20000);

  it('shows Data de Liquidação and Liquidada badge when Já liquidada? toggle is clicked', async () => {
    const config = createConfig();
    config.defaultValues = { ...validValues, ehRecorrente: false, quantidadeParcelas: 1 };
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Boleto', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());
    expect(await screen.findByText('Já liquidada?')).toBeInTheDocument();

    // Click the first toggle switch (TermsValueSection's "Já liquidada?" toggle)
    const toggle = screen.getAllByRole('switch')[0];
    fireEvent.click(toggle);

    expect(screen.getByText('Data de Liquidação')).toBeInTheDocument();
    expect(screen.getByText('Liquidada')).toBeInTheDocument();
  }, 20000);

  it('shows AI category suggestion when description is long enough', async () => {
    vi.mocked(agenteApi.categorizar).mockResolvedValue({
      itens: [{ contaGerencialId: 'cg-ai', contaGerencialDescricao: 'Serviços de TI', confianca: 0.9 }]
    } as never);

    const config = createConfig();
    // Start without any category so AI suggestion shows
    config.defaultValues = { ...validValues, ehRecorrente: false, rateios: [{ contaGerencialId: '', valor: 0 }] };
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadPessoaOptions).toHaveBeenCalled());

    const descricaoInput = screen.getByPlaceholderText(/Aluguel mensal/i);
    await userEvent.clear(descricaoInput);
    await userEvent.type(descricaoInput, 'Manutenção do servidor');

    await waitFor(() => expect(agenteApi.categorizar).toHaveBeenCalled(), { timeout: 2000 });
    expect(await screen.findByText(/IA sugere:/i, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText('Serviços de TI')).toBeInTheDocument();

    // Click "Usar" to apply the suggestion
    fireEvent.click(screen.getByRole('button', { name: 'Usar' }));
    await waitFor(() => expect(screen.queryByText(/IA sugere:/i)).not.toBeInTheDocument());
  }, 20000);

  it('não chama a IA ao abrir um lançamento existente nem quando já há categoria (PERF-01)', async () => {
    vi.mocked(agenteApi.categorizar).mockClear();
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false, descricao: 'Manutenção do servidor', rateios: [{ contaGerencialId: '', valor: 0 }] });
    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByDisplayValue('Manutenção do servidor')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(agenteApi.categorizar).not.toHaveBeenCalled();
  }, 20000);

  it('não sugere categoria se o lançamento já tem uma (PERF-01)', async () => {
    vi.mocked(agenteApi.categorizar).mockClear();
    const config = createConfig();
    config.defaultValues = { ...validValues, ehRecorrente: false, rateios: [{ contaGerencialId: 'cg-1', valor: 0 }] };
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);
    await waitFor(() => expect(config.loadPessoaOptions).toHaveBeenCalled());

    const descricaoInput = screen.getByPlaceholderText(/Aluguel mensal/i);
    await userEvent.clear(descricaoInput);
    await userEvent.type(descricaoInput, 'Manutenção do servidor');
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(agenteApi.categorizar).not.toHaveBeenCalled();
  }, 20000);

  it('shows conta vinculada cancel dialog and Não só esta cancels only this entry', async () => {
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false });
    config.detail.mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1',
      contaVinculada: {
        id: 'vinc-1',
        tipo: 'Receber',
        descricao: 'Reembolso',
        valorLiquido: 95,
        statusCodigo: 'PENDENTE',
        statusNome: 'Pendente',
        dataVencimento: '2026-04-20'
      }
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);

    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar Título' }));

    // Generic confirm dialog appears first
    expect(await screen.findByText('Confirmar Cancelamento')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sim, cancelar' }));

    // Conta vinculada cancel dialog appears
    expect(await screen.findByText('Conta vinculada (reembolso)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Não, só esta' }));

    await waitFor(() => expect(config.cancelar).toHaveBeenCalledWith('123', {}));
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/contas-pagar'));
  }, 30000);

  it('cancela as duas contas numa chamada só, com cancelarContaVinculada (ARQ-02)', async () => {
    const { financeiroApi } = await import('../../services/http/financeiro-api');
    const config = createConfig();
    config.toFormValues.mockReturnValue({ ...validValues, ehRecorrente: false });
    config.detail.mockResolvedValue({
      statusCodigo: 'PENDENTE',
      dataLiquidacao: null,
      dataVencimento: '2026-04-20',
      contaBancariaId: 'cb1',
      contaVinculada: { id: 'vinc-1', tipo: 'Receber', descricao: 'Reembolso', valorLiquido: 95, statusCodigo: 'PENDENTE', statusNome: 'Pendente', dataVencimento: '2026-04-20' }
    });

    renderWithRoute('/contas-pagar/123', '/contas-pagar/:id', config);
    expect(await screen.findByDisplayValue('Despesa de teste')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar Título' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, cancelar ambas' }));

    await waitFor(() => expect(config.cancelar).toHaveBeenCalledWith('123', { cancelarContaVinculada: true }));
    expect(config.cancelar).toHaveBeenCalledTimes(1);
    expect(financeiroApi.contasReceber.cancelar).not.toHaveBeenCalled();
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/contas-pagar'));
  }, 30000);

  it('alterna "gerar reembolso" pelo controle do formulário', async () => {
    const config = createConfig();
    config.defaultValues = { ...validValues, ehRecorrente: false, quantidadeParcelas: 1 };
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Boleto', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());

    const reembolsoToggle = screen.getByRole('switch', { name: /reembolso/i });
    expect(reembolsoToggle).toBeInTheDocument();
    expect(reembolsoToggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(reembolsoToggle);
    expect(reembolsoToggle).toHaveAttribute('aria-checked', 'true');
  }, 20000);

  it('aviso de duplicata vem do backend (409 CONTA_DUPLICADA) e "Criar mesmo assim" reenvia com criarMesmoAssim', async () => {
    const config = createConfig();
    config.key = 'contas-receber';
    config.tipo = 'receber';
    config.routeBase = '/contas-receber';
    config.defaultValues = { ...validValues, ehRecorrente: false, cartaoId: '' };
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Boleto', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    config.create = vi
      .fn()
      .mockRejectedValueOnce(contaDuplicadaError())
      .mockResolvedValueOnce({ id: 'novo-1' });
    renderWithRoute('/contas-receber/novo', '/contas-receber/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    fireEvent.click(await screen.findByRole('button', { name: /Criar mesmo assim/i }));
    await waitFor(() => expect(config.create).toHaveBeenCalledTimes(2));
    expect(config.create.mock.calls[0][1]).toBeUndefined();
    expect(config.create.mock.calls[1][1]).toEqual({ criarMesmoAssim: true });
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/contas-receber'));
  }, 20000);

  it('"Criar mesmo assim" tocado duas vezes cria um único lançamento (BUG-19)', async () => {
    const config = createConfig();
    config.key = 'contas-receber';
    config.tipo = 'receber';
    config.routeBase = '/contas-receber';
    config.defaultValues = { ...validValues, ehRecorrente: false, cartaoId: '' };
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Boleto', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    let resolveCreate: (value: unknown) => void = () => {};
    config.create = vi
      .fn()
      .mockRejectedValueOnce(contaDuplicadaError())
      .mockImplementationOnce(() => new Promise((resolve) => { resolveCreate = resolve; }));
    renderWithRoute('/contas-receber/novo', '/contas-receber/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    const criar = await screen.findByRole('button', { name: /Criar mesmo assim/i });
    fireEvent.click(criar);
    fireEvent.click(criar);
    await waitFor(() => expect(config.create).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: /Criar mesmo assim/i })).toBeDisabled();

    resolveCreate({ id: 'novo-1' });
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/contas-receber'));
    expect(config.create).toHaveBeenCalledTimes(2);
  }, 20000);

  it('segundo 409 depois de "Criar mesmo assim" mostra o erro em vez de sumir', async () => {
    const config = createConfig();
    config.key = 'contas-receber';
    config.tipo = 'receber';
    config.routeBase = '/contas-receber';
    config.defaultValues = { ...validValues, ehRecorrente: false, cartaoId: '' };
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Boleto', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    config.create = vi.fn().mockRejectedValueOnce(contaDuplicadaError()).mockRejectedValueOnce(contaDuplicadaError());
    renderWithRoute('/contas-receber/novo', '/contas-receber/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));
    fireEvent.click(await screen.findByRole('button', { name: /Criar mesmo assim/i }));

    await waitFor(() => expect(config.create).toHaveBeenCalledTimes(2));
    expect((await screen.findAllByText(/Já existe 1 conta em aberto parecida/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Criar mesmo assim/i })).not.toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalledWith('/contas-receber');
  }, 20000);

  it('duplicata → fatura indisponível: "Incluir na próxima fatura" mantém criarMesmoAssim', async () => {
    const config = createConfig();
    config.create = vi
      .fn()
      .mockRejectedValueOnce(contaDuplicadaError())
      .mockRejectedValueOnce(faturaIndisponivelError())
      .mockResolvedValueOnce({ id: 'novo-1' });
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    expect(await screen.findByText('Rateio por Centro de Custo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));
    fireEvent.click(await screen.findByRole('button', { name: /Criar mesmo assim/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Incluir na próxima fatura' }));

    await waitFor(() => expect(config.create).toHaveBeenCalledTimes(3));
    expect(config.create.mock.calls[1][1]).toEqual({ criarMesmoAssim: true });
    expect(config.create.mock.calls[2][1]).toEqual({ criarMesmoAssim: true, forcarProximaFatura: true });
  }, 20000);

  it('reembolso de conta a pagar: quem pagou vira recebedor e quem recebeu vira pagador', async () => {
    const config = createConfig();
    config.defaultValues = { ...validValues, ehRecorrente: false, quantidadeParcelas: 1, cartaoId: '' };
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Boleto', value: 'f1', ehCartao: false, baixarAutomaticamente: false }
    ]);
    config.create.mockResolvedValue({
      id: 'cp-1',
      recebedorId: 'p1',
      pagadorId: 'p2',
      valorLiquido: 95,
      dataVencimento: '2026-04-20',
      descricao: 'Despesa de teste'
    });
    renderWithRoute('/contas-pagar/novo', '/contas-pagar/novo', config);

    await waitFor(() => expect(config.loadFormaPagamentoOptions).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('switch', { name: /reembolso/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar lançamento' }));

    const modal = await screen.findByTestId('reembolso-quick-launch');
    expect(JSON.parse(modal.textContent ?? '{}')).toEqual(
      expect.objectContaining({ tipo: 'receber', pessoaId: 'p2', membroId: 'p1', contaVinculadaOrigemId: 'cp-1' })
    );
  }, 20000);
});

function contaDuplicadaError() {
  return {
    isAxiosError: true,
    message: 'Request failed with status code 409',
    response: {
      status: 409,
      data: {
        code: 'CONTA_DUPLICADA',
        message: 'Já existe 1 conta em aberto parecida.',
        duplicadas: [
          { id: 'd1', descricao: 'Despesa de teste', pessoaNome: 'Fulano', valorLiquido: 100, dataVencimento: '2026-04-20', statusNome: 'Pendente', statusCodigo: 'PENDENTE' }
        ]
      }
    }
  };
}

function faturaIndisponivelError() {
  return new AxiosError('Unprocessable', '422', undefined, undefined, {
    data: { code: 'FATURA_INDISPONIVEL', message: 'A fatura de 07/2026 já está fechada. Deseja incluí-la na próxima fatura?' },
    status: 422,
    statusText: 'Unprocessable Entity',
    headers: {},
    config: {} as never
  });
}
