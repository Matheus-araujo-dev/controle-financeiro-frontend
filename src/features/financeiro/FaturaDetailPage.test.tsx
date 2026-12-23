import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { FaturaDetailPage } from './FaturaDetailPage';
import { useAuthStore } from '../../store/auth-store';
import { financeiroApi } from '../../services/http/financeiro-api';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    contasPagar: {},
    contasReceber: {},
    movimentacoes: {},
    faturas: {
      listar: vi.fn(),
      obterPorId: vi.fn(),
      listarItens: vi.fn(),
      pagar: vi.fn(),
      fechar: vi.fn(),
      estornar: vi.fn()
    }
  }
}));

vi.mock('../../services/http/conciliacao-fatura-api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../services/http/conciliacao-fatura-api')>();
  return { ...original, conciliacaoFaturaApi: { ...original.conciliacaoFaturaApi, listar: vi.fn().mockResolvedValue([]) } };
});

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasBancarias: {
      listar: vi.fn()
    },
    pessoas: {
      listar: vi.fn()
    }
  }
}));

describe('FaturaDetailPage', () => {
  let queryClient: QueryClient;

  function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();
    vi.mocked(conciliacaoFaturaApi.listar).mockResolvedValue([]);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 200,
      totalItems: 0,
      totalPages: 0
    } as never);
  });

  it('com documento importado mostra o total do PDF e o conferido', async () => {
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 4000, valorConferido: 0, valorDocumento: 4000, quantidadeItens: 0,
      statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: []
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 });
    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    expect(await screen.findByText('Total da fatura (PDF)')).toBeInTheDocument();
    expect(screen.getByTestId('fatura-conferencia').textContent).toMatch(/^conferido R\$\s?0,00 de R\$\s?4\.000,00$/);
  });

  it('mostra os itens da importação e pede confirmação antes de fechar a fatura', async () => {
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(conciliacaoFaturaApi.listar).mockResolvedValue([
      { id: 's1', nomeArquivo: 'mp.pdf', status: 'EmRevisao', criadoEmUtc: '2026-04-06T12:00:00Z', totalItens: 16, itensConciliados: 0 }
    ]);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 0, quantidadeItens: 0, statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: []
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 });
    vi.mocked(financeiroApi.faturas.fechar).mockResolvedValue({} as never);
    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    expect(await screen.findByText('16 na importação · 0 confirmados')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar para faturas' })).toHaveAttribute('href', '/faturas');
    await userEvent.click(screen.getByRole('button', { name: 'Fechar fatura' }));
    expect(financeiroApi.faturas.fechar).not.toHaveBeenCalled();
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Fechar fatura' }));
    await waitFor(() => expect(financeiroApi.faturas.fechar).toHaveBeenCalledWith(expect.any(String), null));
  });

  it('se fechar falhar, o código digitado continua no diálogo', async () => {
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 0, quantidadeItens: 0, statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: []
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 });
    vi.mocked(financeiroApi.faturas.fechar).mockRejectedValueOnce(new Error('Falhou'));
    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    const boleto = '00190500954014481606906809350314337370000000100';
    await userEvent.click(await screen.findByRole('button', { name: 'Fechar fatura' }));
    let dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText(/código de pagamento \(pix ou boleto\)/i), boleto);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Fechar fatura' }));
    await waitFor(() => expect(financeiroApi.faturas.fechar).toHaveBeenCalledWith('f1', boleto));
    expect(await screen.findByText('Falhou')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Fechar fatura' }));
    dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByLabelText(/código de pagamento \(pix ou boleto\)/i)).toHaveValue(boleto);
  });

  it('Membro não vê fechar, reabrir, pagar nem estornar', async () => {
    useAuthStore.setState({
      currentUser: { userId: 'u1', displayName: 'Ana', workspace: { id: 'w1', nome: 'Casa', papel: 'Membro' } }
    } as never);
    try {
      vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
      vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
        id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
        dataVencimento: '2026-04-20', valorTotal: 100, quantidadeItens: 0, statusCodigo: 'FECHADA', statusNome: 'Fechada', itens: []
      } as never);
      vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 });
      render(
        <MemoryRouter initialEntries={['/faturas/f1']}>
          <Routes>
            <Route path="/faturas/:id" element={<FaturaDetailPage />} />
          </Routes>
        </MemoryRouter>,
        { wrapper: TestWrapper }
      );
      expect(await screen.findByText('Só administradores da família registram o pagamento da fatura.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Reabrir fatura' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Fechar fatura' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Confirmar pagamento' })).not.toBeInTheDocument();
      // O código de pagamento continua editável para o membro.
      expect(screen.getByRole('button', { name: /informar código/i })).toBeInTheDocument();
    } finally {
      useAuthStore.setState({ currentUser: null, token: null } as never);
    }
  });

  it('mostra a compra cancelada e o estorno como par que soma zero (PRD-01)', async () => {
    const base = { contaPagarId: 'cp-cancelada', recebedorNome: 'Loja', pagadorNome: null, dataCompra: '2026-04-05', numeroParcela: 1, quantidadeParcelas: 1 };
    const itens = [
      { ...base, descricao: 'Fone', valorLiquido: 250, statusCodigo: 'CANCELADA', ehEstorno: false },
      { ...base, descricao: 'Estorno: Fone', valorLiquido: -250, statusCodigo: 'ESTORNO', ehEstorno: true }
    ];
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 0, quantidadeItens: 2,
      statusCodigo: 'ABERTA', statusNome: 'Aberta', itens
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: itens, page: 1, pageSize: 50, totalItems: 2, totalPages: 1 });
    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    expect((await screen.findAllByText('Estorno: Fone')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Fone').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Crédito de estorno').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Compra cancelada').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/-R\$\s?250,00/).length).toBeGreaterThan(0);
  });

  it.each([false, true])('opens the payable account from an invoice item (refund: %s)', async (ehEstorno) => {
    const item = {
      contaPagarId: 'conta-original', descricao: ehEstorno ? 'Estorno: Compra' : 'Compra de tênis',
      recebedorNome: 'Loja', pagadorNome: null, dataCompra: '2026-04-05',
      valorLiquido: ehEstorno ? -100 : 100, statusCodigo: ehEstorno ? 'ESTORNO' : 'EM_FATURA',
      numeroParcela: 1, quantidadeParcelas: 1, ehEstorno
    };
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 100, quantidadeItens: 1,
      statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: [item]
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({
      items: [item], page: 1, pageSize: 50, totalItems: 1, totalPages: 1
    });
    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
          <Route path="/contas-pagar/:id" element={<p>Detalhe da conta a pagar</p>} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    // A linha inteira abre a conta a pagar: não há mais botão "Detalhar".
    const descricao = (await screen.findAllByText(item.descricao))[0];
    expect(screen.queryByRole('link', { name: 'Detalhar' })).toBeNull();
    await userEvent.click(descricao);
    expect(await screen.findByText('Detalhe da conta a pagar')).toBeInTheDocument();
  });

  it('coluna Gerou reembolso: "Sim" abre o reembolso sem abrir o item; filtros da URL viajam no returnTo', async () => {
    const comReembolso = {
      contaPagarId: 'cp-r', descricao: 'Jantar reembolsável', recebedorNome: 'Restaurante', pagadorNome: null,
      dataCompra: '2026-04-05', valorLiquido: 300, statusCodigo: 'EM_FATURA', numeroParcela: 1, quantidadeParcelas: 1,
      ehEstorno: false, gerouReembolso: true, reembolsoContaReceberIds: ['cr-1', 'cr-2'], reembolsoContaReceberId: 'cr-1'
    };
    const semReembolso = { ...comReembolso, contaPagarId: 'cp-n', descricao: 'Padaria', gerouReembolso: false, reembolsoContaReceberIds: [], reembolsoContaReceberId: null };
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 600, quantidadeItens: 2,
      statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: [comReembolso, semReembolso]
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockClear();
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({
      items: [comReembolso, semReembolso], page: 2, pageSize: 10, totalItems: 12, totalPages: 2
    } as never);
    function Destino({ nome }: { nome: string }) {
      const location = useLocation();
      return <p>{nome} {(location.state as { returnTo?: string } | null)?.returnTo}</p>;
    }
    render(
      <MemoryRouter initialEntries={['/faturas/f1?itensPagina=2&itensPorPagina=10&itensOrdem=valorLiquido&itensDirecao=Desc&itensPagador=p9']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
          <Route path="/contas-receber/:id" element={<Destino nome="Reembolso" />} />
          <Route path="/contas-pagar/:id" element={<Destino nome="Conta a pagar" />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    expect((await screen.findAllByText('Jantar reembolsável')).length).toBeGreaterThan(0);
    await waitFor(() => expect(financeiroApi.faturas.listarItens).toHaveBeenCalledWith('f1', expect.objectContaining({
      page: 2, pageSize: 10, sortBy: 'valorLiquido', sortDirection: 'Desc', pagadorIds: ['p9']
    })));
    expect(screen.queryByText('Status')).toBeNull();
    expect(screen.getAllByText('Não').length).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole('button', { name: /Abrir reembolso de Jantar/ })[0]);
    expect(await screen.findByText(
      'Reembolso /faturas/f1?itensPagina=2&itensPorPagina=10&itensOrdem=valorLiquido&itensDirecao=Desc&itensPagador=p9'
    )).toBeInTheDocument();
  });

  it('filtros dos itens: lê da URL, envia à API, mostra chips e a coluna Recorrente', async () => {
    const recorrente = {
      contaPagarId: 'cp-rec', descricao: 'Streaming', recebedorNome: 'Serviço', pagadorNome: null, dataCompra: '2026-04-05',
      valorLiquido: 40, statusCodigo: 'EM_FATURA', numeroParcela: 1, quantidadeParcelas: 1, ehEstorno: false, ehRecorrente: true
    };
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({ items: [{ id: 'r1', nome: 'Serviço' }], page: 1, pageSize: 200, totalItems: 1, totalPages: 1 } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 40, quantidadeItens: 1,
      statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: [recorrente]
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: [recorrente], page: 1, pageSize: 50, totalItems: 1, totalPages: 1 } as never);
    render(
      <MemoryRouter initialEntries={['/faturas/f1?itensDescricao=stream&itensRecebedor=r1&itensValorMin=10&itensValorMax=50&itensDataInicial=2026-04-01&itensDataFinal=2026-04-30&itensReembolso=nao&itensParcelado=nao&itensRecorrente=sim']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    await waitFor(() => expect(financeiroApi.faturas.listarItens).toHaveBeenCalledWith('f1', expect.objectContaining({
      descricao: 'stream', recebedorIds: ['r1'], valorMinimo: 10, valorMaximo: 50, dataInicial: '2026-04-01', dataFinal: '2026-04-30',
      gerouReembolso: false, parcelado: false, ehRecorrente: true
    })));
    expect(await screen.findByText('Somente recorrentes')).toBeInTheDocument();
    expect(screen.getByText('Recebedor: Serviço')).toBeInTheDocument();
    expect(screen.getByText('Recorrente')).toBeInTheDocument();
    expect(screen.getByTitle('Compra recorrente (gerada por uma regra de recorrência)')).toBeInTheDocument();

    vi.mocked(financeiroApi.faturas.listarItens).mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Remover filtro Somente recorrentes' }));
    await waitFor(() => expect(financeiroApi.faturas.listarItens).toHaveBeenCalledWith('f1', expect.objectContaining({ ehRecorrente: undefined })));
  });

  it('abrir um item leva o returnTo com a URL atual da fatura', async () => {
    const item = {
      contaPagarId: 'cp1', descricao: 'Mercado', recebedorNome: 'Loja', pagadorNome: null, dataCompra: '2026-04-05',
      valorLiquido: 10, statusCodigo: 'EM_FATURA', numeroParcela: 1, quantidadeParcelas: 1, ehEstorno: false
    };
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({ items: [] } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1', cartaoNome: 'Visa', competencia: '2026-04', dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20', valorTotal: 10, quantidadeItens: 1,
      statusCodigo: 'ABERTA', statusNome: 'Aberta', itens: [item]
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({ items: [item], page: 1, pageSize: 50, totalItems: 1, totalPages: 1 } as never);
    function Destino() {
      const location = useLocation();
      return <p>Destino {(location.state as { returnTo?: string } | null)?.returnTo}</p>;
    }
    render(
      <MemoryRouter initialEntries={['/faturas/f1?itensPagador=p1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
          <Route path="/contas-pagar/:id" element={<Destino />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );
    await userEvent.click((await screen.findAllByText('Mercado'))[0]);
    expect(await screen.findByText('Destino /faturas/f1?itensPagador=p1')).toBeInTheDocument();
  });

  it('loads the invoice detail, renders the redesigned summary and pays the invoice', async () => {
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({
      items: [
        {
          id: 'cb1',
          nome: 'Conta principal',
          banco: 'Banco Exemplo',
          agencia: null,
          numeroConta: null,
          tipoConta: null,
          saldoInicial: 0,
          dataSaldoInicial: '2026-04-01',
          ativo: true
        }
      ],
      page: 1,
      pageSize: 100,
      totalItems: 1,
      totalPages: 1
    } as never);
    const mockItem = {
      contaPagarId: 'cp1',
      descricao: 'Compra cartao abril A',
      recebedorNome: 'Fornecedor X',
      pagadorNome: null,
      dataCompra: '2026-04-05',
      valorLiquido: 100,
      statusCodigo: 'PENDENTE',
      numeroParcela: 1,
      quantidadeParcelas: 1
    };
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1',
      cartaoId: 'c1',
      cartaoNome: 'Visa Corporate',
      competencia: '2026-04',
      dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20',
      valorTotal: 150,
      dataPagamento: null,
      quantidadeItens: 1,
      contaBancariaPagamentoId: null,
      contaBancariaPagamentoNome: null,
      statusCodigo: 'ABERTA',
      statusNome: 'Aberta',
      observacao: null,
      itens: [mockItem],
      createdAtUtc: '2026-04-10T00:00:00Z',
      updatedAtUtc: '2026-04-10T00:00:00Z'
    });
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({
      items: [mockItem],
      page: 1,
      pageSize: 20,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(financeiroApi.faturas.pagar).mockResolvedValue({
      id: 'f1',
      cartaoId: 'c1',
      cartaoNome: 'Visa Corporate',
      competencia: '2026-04',
      dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20',
      valorTotal: 150,
      dataPagamento: '2026-04-20',
      quantidadeItens: 1,
      contaBancariaPagamentoId: 'cb1',
      contaBancariaPagamentoNome: 'Conta principal',
      statusCodigo: 'PAGA',
      statusNome: 'Paga',
      observacao: 'Pagamento integral',
      itens: [
        {
          contaPagarId: 'cp1',
          descricao: 'Compra cartao abril A',
          recebedorNome: 'Fornecedor X',
      pagadorNome: null,
          dataCompra: '2026-04-05',
          valorLiquido: 100,
          statusCodigo: 'LIQUIDADA',
          numeroParcela: 1,
          quantidadeParcelas: 1
        }
      ],
      createdAtUtc: '2026-04-10T00:00:00Z',
      updatedAtUtc: '2026-04-20T00:00:00Z'
    });

    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );

    expect(await screen.findByText('Visa Corporate')).toBeInTheDocument();
    expect(screen.getByText('Valor total')).toBeInTheDocument();
    expect(screen.getByText('Itens vinculados a esta fatura')).toBeInTheDocument();
    expect(screen.getByText('Compra cartao abril A')).toBeInTheDocument();

    const combobox = screen.getByRole('combobox', { name: 'Conta bancária' });
    await userEvent.click(combobox);
    await userEvent.click(await screen.findByText('Conta principal — Banco Exemplo'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' }));

    await waitFor(() =>
      expect(financeiroApi.faturas.pagar).toHaveBeenCalledWith('f1', {
        dataPagamento: '2026-04-20',
        contaBancariaPagamentoId: 'cb1',
        observacao: null
      })
    );

    expect(await screen.findByText('Resumo do pagamento')).toBeInTheDocument();
    expect(screen.getAllByText('Paga').length).toBeGreaterThan(0);
  }, 20000);

  it('allows reverting a paid invoice back to aberta', async () => {
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 100,
      totalItems: 0,
      totalPages: 0
    } as never);
    vi.mocked(financeiroApi.faturas.listarItens).mockResolvedValue({
      items: [{
        contaPagarId: 'cp1',
        descricao: 'Compra cartao abril A',
        recebedorNome: 'Fornecedor X',
      pagadorNome: null,
        dataCompra: '2026-04-05',
        valorLiquido: 100,
        statusCodigo: 'LIQUIDADA',
        numeroParcela: 1,
        quantidadeParcelas: 1
      }],
      page: 1,
      pageSize: 20,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({
      id: 'f1',
      cartaoId: 'c1',
      cartaoNome: 'Visa Corporate',
      competencia: '2026-04',
      dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20',
      valorTotal: 150,
      dataPagamento: '2026-04-20',
      quantidadeItens: 1,
      contaBancariaPagamentoId: 'cb1',
      contaBancariaPagamentoNome: 'Conta principal',
      statusCodigo: 'PAGA',
      statusNome: 'Paga',
      observacao: 'Pagamento integral',
      itens: [
        {
          contaPagarId: 'cp1',
          descricao: 'Compra cartao abril A',
          recebedorNome: 'Fornecedor X',
      pagadorNome: null,
          dataCompra: '2026-04-05',
          valorLiquido: 100,
          statusCodigo: 'LIQUIDADA',
          numeroParcela: 1,
          quantidadeParcelas: 1
        }
      ],
      createdAtUtc: '2026-04-10T00:00:00Z',
      updatedAtUtc: '2026-04-20T00:00:00Z'
    });
    vi.mocked(financeiroApi.faturas.estornar).mockResolvedValue({
      id: 'f1',
      cartaoId: 'c1',
      cartaoNome: 'Visa Corporate',
      competencia: '2026-04',
      dataFechamento: '2026-04-10',
      dataVencimento: '2026-04-20',
      valorTotal: 150,
      dataPagamento: null,
      quantidadeItens: 1,
      contaBancariaPagamentoId: null,
      contaBancariaPagamentoNome: null,
      statusCodigo: 'ABERTA',
      statusNome: 'Aberta',
      observacao: 'Pagamento integral',
      itens: [
        {
          contaPagarId: 'cp1',
          descricao: 'Compra cartao abril A',
          recebedorNome: 'Fornecedor X',
      pagadorNome: null,
          dataCompra: '2026-04-05',
          valorLiquido: 100,
          statusCodigo: 'PENDENTE',
          numeroParcela: 1,
          quantidadeParcelas: 1
        }
      ],
      createdAtUtc: '2026-04-10T00:00:00Z',
      updatedAtUtc: '2026-04-21T00:00:00Z'
    });

    render(
      <MemoryRouter initialEntries={['/faturas/f1']}>
        <Routes>
          <Route path="/faturas/:id" element={<FaturaDetailPage />} />
        </Routes>
      </MemoryRouter>,
      { wrapper: TestWrapper }
    );

    expect(await screen.findByText('Resumo do pagamento')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Estornar pagamento' }));
    // UX-W-08: estorno pede confirmação antes de chamar a API.
    expect(financeiroApi.faturas.estornar).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Estornar pagamento' }));

    await waitFor(() => expect(financeiroApi.faturas.estornar).toHaveBeenCalledWith('f1'));
    expect(await screen.findByText('Registrar pagamento')).toBeInTheDocument();
    expect(screen.getAllByText('Aberta').length).toBeGreaterThan(0);
  });
});

